// SPDX-License-Identifier: MIT

import { priorities, priorityWeight, type Priority } from './priorities.js';

export interface EmitterEventInfo {
	readonly name: string;
	readonly source: Emitter;
	readonly path: ReadonlyArray<Emitter>;
	readonly stopped: boolean;
	stop(): void;
	off(): void;
}

export type EmitterCallback = (info: EmitterEventInfo, ...args: unknown[]) => void;

export interface ListenerOptions {
	priority?: Priority;
}

interface ListenerRecord {
	callback: EmitterCallback;
	priority: number;
	once: boolean;
	removed: boolean;
}

interface ExternalListenerRecord {
	target: Emitter;
	event: string;
	callback: EmitterCallback;
}

class EventInfo implements EmitterEventInfo {
	private _activeCallback: EmitterCallback | null = null;
	private _activeEvent = '';
	private _activeEmitter: Emitter | null = null;
	private readonly _state: { stopped: boolean };

	constructor(
		public readonly name: string,
		public readonly source: Emitter,
		public readonly path: ReadonlyArray<Emitter>,
		state: { stopped: boolean } = { stopped: false },
	) {
		this._state = state;
	}

	get stopped(): boolean {
		return this._state.stopped;
	}

	stop(): void {
		this._state.stopped = true;
	}

	off(): void {
		if (!this._activeCallback || !this._activeEmitter) return;
		this._activeEmitter.off(this._activeEvent, this._activeCallback);
	}

	_activate(emitter: Emitter, callback: EmitterCallback, event: string): void {
		this._activeEmitter = emitter;
		this._activeCallback = callback;
		this._activeEvent = event;
	}

	_createDelegated(path: ReadonlyArray<Emitter>): EventInfo {
		return new EventInfo(this.name, this.source, path, this._state);
	}
}

export class Emitter {
	private readonly _listeners = new Map<string, ListenerRecord[]>();
	private readonly _externalListeners: ExternalListenerRecord[] = [];
	private readonly _delegations = new Map<Emitter, Set<string>>();

	on(event: string, callback: EmitterCallback, options?: ListenerOptions): void {
		this._insertListener(event, callback, options, false);
	}

	once(event: string, callback: EmitterCallback, options?: ListenerOptions): void {
		this._insertListener(event, callback, options, true);
	}

	off(event: string, callback: EmitterCallback): void {
		const list = this._listeners.get(event);
		if (!list) return;
		let removed = false;
		for (const entry of list) {
			if (entry.callback === callback) {
				entry.removed = true;
				removed = true;
			}
		}
		if (!removed) return;
		const live = list.filter(entry => !entry.removed);
		if (live.length > 0) {
			list.length = 0;
			list.push(...live);
		} else {
			this._listeners.delete(event);
		}
	}

	listenTo(emitter: Emitter, event: string, callback: EmitterCallback, options?: ListenerOptions): void {
		this._externalListeners.push({ target: emitter, event, callback });
		emitter.on(event, callback, options);
	}

	stopListening(emitter?: Emitter, event?: string, callback?: EmitterCallback): void {
		for (let i = this._externalListeners.length - 1; i >= 0; i--) {
			const record = this._externalListeners[i]!;
			const matches =
				(!emitter || record.target === emitter) &&
				(!event || record.event === event) &&
				(!callback || record.callback === callback);
			if (!matches) continue;
			record.target.off(record.event, record.callback);
			this._externalListeners.splice(i, 1);
		}
		if (!emitter || emitter === this) {
			this._removeOwnListeners(event, callback);
		}
	}

	fire(event: string, ...args: unknown[]): EmitterEventInfo {
		if (!this.hasListeners(event) && !this._hasDelegationFor(event)) {
			return new EventInfo(event, this, [this]);
		}
		const info = new EventInfo(event, this, [this]);
		this._invokeListeners(this._listeners.get(event), info, args);
		if (!info.stopped) this._forwardDelegations(event, args, info);
		return info;
	}

	hasListeners(event?: string): boolean {
		if (event) return this._listeners.get(event)?.some(listener => !listener.removed) ?? false;
		for (const listeners of this._listeners.values()) {
			if (listeners.some(listener => !listener.removed)) return true;
		}
		return false;
	}

	delegate(events: string | string[], to: Emitter): void {
		const list = Array.isArray(events) ? events : [events];
		let set = this._delegations.get(to);
		if (!set) {
			set = new Set<string>();
			this._delegations.set(to, set);
		}
		for (const evt of list) set.add(evt);
	}

	stopDelegating(events?: string | string[], to?: Emitter): void {
		const targets = to ? [to] : [...this._delegations.keys()];
		const filter = events ? new Set(Array.isArray(events) ? events : [events]) : null;
		for (const target of targets) {
			const set = this._delegations.get(target);
			if (!set) continue;
			if (!filter) {
				this._delegations.delete(target);
				continue;
			}
			for (const evt of filter) set.delete(evt);
			if (set.size === 0) this._delegations.delete(target);
		}
	}

	private _insertListener(
		event: string,
		callback: EmitterCallback,
		options: ListenerOptions | undefined,
		once: boolean,
	): void {
		const priority = priorityWeight(options?.priority ?? priorities.normal);
		const record: ListenerRecord = { callback, priority, once, removed: false };
		let list = this._listeners.get(event);
		if (!list) {
			list = [record];
			this._listeners.set(event, list);
			return;
		}
		let i = 0;
		while (i < list.length && list[i]!.priority >= priority) i++;
		list.splice(i, 0, record);
	}

	private _invokeListeners(listeners: ListenerRecord[] | undefined, info: EventInfo, args: unknown[]): void {
		if (!listeners || listeners.length === 0) return;
		const snapshot = listeners.slice();
		let compactNeeded = false;
		for (const entry of snapshot) {
			if (entry.removed) {
				compactNeeded = true;
				continue;
			}
			if (info.stopped) break;
			info._activate(this, entry.callback, info.name);
			entry.callback(info, ...args);
			if (entry.once) {
				entry.removed = true;
				compactNeeded = true;
			}
		}
		if (compactNeeded) {
			const live = listeners.filter(e => !e.removed);
			listeners.length = 0;
			listeners.push(...live);
		}
	}

	private _removeOwnListeners(event?: string, callback?: EmitterCallback): void {
		const entries = event ? [[event, this._listeners.get(event)] as const] : [...this._listeners.entries()];
		for (const [eventName, listeners] of entries) {
			if (!listeners) continue;
			for (const listener of listeners) {
				if (!callback || listener.callback === callback) listener.removed = true;
			}
			const live = listeners.filter(listener => !listener.removed);
			if (live.length > 0) {
				listeners.length = 0;
				listeners.push(...live);
			} else {
				this._listeners.delete(eventName);
			}
		}
	}

	private _forwardDelegations(event: string, args: unknown[], info: EventInfo): void {
		const path = info.path;
		if (path.length > 32) return; // safety ceiling; cycle should catch before this
		for (const [target, events] of this._delegations) {
			if (info.stopped) break;
			if (!events.has(event)) continue;
			if (path.includes(target)) continue;
			const delegatedInfo = info._createDelegated([...path, target]);
			target._invokeListeners(target._listeners.get(event), delegatedInfo, args);
			if (!delegatedInfo.stopped) {
				target._forwardDelegations(event, args, delegatedInfo);
			}
		}
	}

	private _hasDelegationFor(event: string): boolean {
		for (const events of this._delegations.values()) {
			if (events.has(event)) return true;
		}
		return false;
	}
}
