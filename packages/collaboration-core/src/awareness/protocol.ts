// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import {
	AWARENESS_MESSAGE_TYPE,
	AWARENESS_PROTOCOL_VERSION,
	type AwarenessApplyResult,
	type AwarenessChangeEvent,
	type AwarenessLocalUpdate,
	type AwarenessMessage,
	type AwarenessOutgoingEvent,
	type AwarenessProtocolOptions,
	type AwarenessRemoveMessage,
	type AwarenessState,
	type AwarenessSyncMessage,
	type AwarenessUpdateMessage,
	type AwarenessWireState,
} from './types.js';
import { assertAwarenessWireState, decodeAwarenessMessage } from './validation.js';

const DEFAULT_STALE_TIMEOUT_MS = 30_000;
const EMPTY_RESULT: AwarenessApplyResult = Object.freeze({ changed: false, added: [], updated: [], removed: [] });

export class AwarenessProtocol extends Emitter {
	readonly clientId: string;
	readonly staleTimeoutMs: number;
	private readonly _now: () => number;
	private _local: AwarenessState;
	private readonly _remote = new Map<string, AwarenessState>();

	constructor(options: AwarenessProtocolOptions) {
		super();
		this.clientId = options.clientId;
		this.staleTimeoutMs = options.staleTimeoutMs ?? DEFAULT_STALE_TIMEOUT_MS;
		this._now = options.now ?? Date.now;
		const now = this._now();
		this._local = {
			clientId: options.clientId,
			user: options.user,
			status: 'online',
			cursor: null,
			selection: null,
			metadata: options.metadata,
			updatedAt: now,
			lastSeenAt: now,
		};
		assertAwarenessWireState(toWireState(this._local));
	}

	get localState(): AwarenessState {
		return cloneState(this._local);
	}

	getRemoteState(clientId: string): AwarenessState | null {
		const state = this._remote.get(clientId);
		return state ? cloneState(state) : null;
	}

	getRemoteStates(): AwarenessState[] {
		return [...this._remote.values()].map(cloneState).sort(compareStates);
	}

	getStates(options: { includeLocal?: boolean } = {}): AwarenessState[] {
		const includeLocal = options.includeLocal ?? true;
		const states = includeLocal ? [cloneState(this._local)] : [];
		states.push(...this.getRemoteStates());
		return states.sort(compareStates);
	}

	updateLocal(update: AwarenessLocalUpdate, options: { broadcast?: boolean } = {}): AwarenessUpdateMessage {
		const now = Math.max(this._now(), this._local.updatedAt + 1);
		this._local = {
			...this._local,
			user: update.user ? { ...this._local.user, ...update.user } : this._local.user,
			status: update.status ?? this._local.status,
			cursor: update.cursor === undefined ? this._local.cursor : update.cursor,
			selection: update.selection === undefined ? this._local.selection : update.selection,
			metadata: update.metadata === undefined ? this._local.metadata : (update.metadata ?? undefined),
			updatedAt: now,
			lastSeenAt: now,
		};
		assertAwarenessWireState(toWireState(this._local));
		const message = this.createUpdateMessage();
		if (options.broadcast ?? true) this._emitOutgoing(message);
		this._emitChange({ changed: true, added: [], updated: [this.clientId], removed: [] });
		return message;
	}

	createUpdateMessage(): AwarenessUpdateMessage {
		return {
			type: AWARENESS_MESSAGE_TYPE,
			schemaVersion: AWARENESS_PROTOCOL_VERSION,
			kind: 'update',
			senderId: this.clientId,
			sentAt: this._now(),
			state: toWireState(this._local),
		};
	}

	createSyncMessage(options: { includeLocal?: boolean } = {}): AwarenessSyncMessage {
		return {
			type: AWARENESS_MESSAGE_TYPE,
			schemaVersion: AWARENESS_PROTOCOL_VERSION,
			kind: 'sync',
			senderId: this.clientId,
			sentAt: this._now(),
			states: this.getStates({ includeLocal: options.includeLocal ?? true }).map(toWireState),
		};
	}

	createRemoveMessage(clientIds: readonly string[] = [this.clientId]): AwarenessRemoveMessage {
		return {
			type: AWARENESS_MESSAGE_TYPE,
			schemaVersion: AWARENESS_PROTOCOL_VERSION,
			kind: 'remove',
			senderId: this.clientId,
			sentAt: this._now(),
			removedClientIds: [...clientIds],
		};
	}

	announce(): AwarenessSyncMessage {
		const message = this.createSyncMessage();
		this._emitOutgoing(message);
		return message;
	}

	removeLocal(options: { broadcast?: boolean } = {}): AwarenessRemoveMessage {
		const message = this.createRemoveMessage();
		if (options.broadcast ?? true) this._emitOutgoing(message);
		return message;
	}

	receiveMessage(input: unknown): AwarenessApplyResult {
		const message = decodeAwarenessMessage(input);
		if (message.senderId === this.clientId) return EMPTY_RESULT;
		let result: AwarenessApplyResult;
		switch (message.kind) {
			case 'update':
				result = this._applyState(message.state);
				break;
			case 'sync':
				result = this._applyStates(message.states);
				break;
			case 'remove':
				result = this.removeRemote(message.removedClientIds);
				break;
		}
		if (result.changed) this._emitChange(result);
		return result;
	}

	removeRemote(clientIds: readonly string[]): AwarenessApplyResult {
		const removed: string[] = [];
		for (const clientId of clientIds) {
			if (clientId === this.clientId) continue;
			if (this._remote.delete(clientId)) removed.push(clientId);
		}
		return removed.length > 0 ? { changed: true, added: [], updated: [], removed } : EMPTY_RESULT;
	}

	sweepExpired(now = this._now()): AwarenessApplyResult {
		const expired: string[] = [];
		for (const [clientId, state] of this._remote) {
			if (now - state.lastSeenAt > this.staleTimeoutMs) expired.push(clientId);
		}
		const result = this.removeRemote(expired);
		if (result.changed) this._emitChange(result);
		return result;
	}

	private _applyStates(states: readonly AwarenessWireState[]): AwarenessApplyResult {
		let changed = false;
		const added: string[] = [];
		const updated: string[] = [];
		for (const state of states) {
			const result = this._applyState(state);
			changed ||= result.changed;
			added.push(...result.added);
			updated.push(...result.updated);
		}
		return changed ? { changed, added, updated, removed: [] } : EMPTY_RESULT;
	}

	private _applyState(wireState: AwarenessWireState): AwarenessApplyResult {
		const state = assertAwarenessWireState(wireState);
		if (state.clientId === this.clientId) return EMPTY_RESULT;
		const existing = this._remote.get(state.clientId);
		if (existing && state.updatedAt <= existing.updatedAt) return EMPTY_RESULT;
		const runtimeState: AwarenessState = { ...cloneWireState(state), lastSeenAt: this._now() };
		this._remote.set(state.clientId, runtimeState);
		if (!existing) return { changed: true, added: [state.clientId], updated: [], removed: [] };
		return { changed: true, added: [], updated: [state.clientId], removed: [] };
	}

	private _emitOutgoing(message: AwarenessMessage): void {
		this.fire('outgoing', { message } satisfies AwarenessOutgoingEvent);
	}

	private _emitChange(result: AwarenessApplyResult): void {
		this.fire('change', { ...result, states: this.getStates() } satisfies AwarenessChangeEvent);
	}
}

function toWireState(state: AwarenessState): AwarenessWireState {
	return {
		clientId: state.clientId,
		user: cloneJson(state.user),
		status: state.status,
		cursor: cloneJson(state.cursor),
		selection: cloneJson(state.selection),
		metadata: cloneJson(state.metadata),
		updatedAt: state.updatedAt,
	};
}

function cloneState(state: AwarenessState): AwarenessState {
	return { ...cloneWireState(toWireState(state)), lastSeenAt: state.lastSeenAt };
}

function cloneWireState(state: AwarenessWireState): AwarenessWireState {
	return cloneJson(state);
}

function cloneJson<T>(value: T): T {
	return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

function compareStates(a: AwarenessState, b: AwarenessState): number {
	return a.clientId.localeCompare(b.clientId);
}
