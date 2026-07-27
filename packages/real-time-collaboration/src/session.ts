// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	cloneSerializedOperation,
	transformSerializedOperation,
	type AwarenessChangeEvent,
	type CollaborationAckEvent,
	type CollaborationQueuedOperation,
	type CollaborationRemoteOperationEvent,
	type CollaborationSerializedOperation,
} from '@editor-clone/collaboration-core';
import { CloudServicesClient, type CloudServicesConnectResult } from '@editor-clone/cloud-services-client';
import { Emitter, type EmitterCallback, type EmitterEventInfo } from '@editor-clone/utils';
import { RealtimeLatencyWindow } from './latency.js';
import { selectionToAwarenessUpdate } from './selection.js';
import type {
	RealTimeAckEvent,
	RealTimeAwarenessEvent,
	RealTimeCloudServicesOptions,
	RealTimeCollaborationSessionOptions,
	RealTimeLocalOperationEvent,
	RealTimePendingEvent,
	RealTimeRemoteOperationEvent,
	RealtimeLatencyStats,
} from './types.js';

export class RealTimeCollaborationSession extends Emitter {
	readonly document: model.Document;
	readonly client: CloudServicesClient;
	readonly latency: RealtimeLatencyWindow;
	private readonly _now: () => number;
	private readonly _submitLocalOperations: boolean;
	private readonly _destroyClientOnDestroy: boolean;
	private _destroyed = false;
	private _applyingRemote = false;
	private _optimisticOperations: CollaborationQueuedOperation[] = [];

	private readonly _handleDocumentChange: EmitterCallback = (_info: EmitterEventInfo, payload?: unknown): void => {
		if (this._destroyed || this._applyingRemote || !this._submitLocalOperations) return;
		this._submitChange(payload as model.ChangeDataPayload | undefined);
	};

	private readonly _handleSelectionChange: EmitterCallback = (): void => {
		if (this._destroyed) return;
		this.updateLocalSelection();
	};

	private readonly _handleRemoteOperation: EmitterCallback = (_info: EmitterEventInfo, event?: unknown): void => {
		if (this._destroyed) return;
		this._applyRemoteOperation(event as CollaborationRemoteOperationEvent);
	};

	private readonly _handleAck: EmitterCallback = (_info: EmitterEventInfo, event?: unknown): void => {
		const ack = event as CollaborationAckEvent;
		this.fire('ack', { ack, pending: ack.pending } satisfies RealTimeAckEvent);
	};

	private readonly _handlePending: EmitterCallback = (_info: EmitterEventInfo, event?: unknown): void => {
		const pending = clonePendingOperations(event as readonly CollaborationQueuedOperation[] | undefined);
		this._optimisticOperations = pending;
		this.fire('pending', { pending } satisfies RealTimePendingEvent);
	};

	private readonly _handleAwarenessChange: EmitterCallback = (_info: EmitterEventInfo, event?: unknown): void => {
		const change = event as AwarenessChangeEvent;
		const states = this.client.awareness.getRemoteStates();
		this._renderRemoteCursors();
		this.fire('awareness', { change, states } satisfies RealTimeAwarenessEvent);
	};

	constructor(options: RealTimeCollaborationSessionOptions) {
		super();
		this.document = options.document;
		this.client = options.client;
		this._now = options.now ?? Date.now;
		this._submitLocalOperations = options.submitLocalOperations ?? true;
		this._destroyClientOnDestroy = options.destroyClientOnDestroy ?? false;
		this.latency = new RealtimeLatencyWindow({ budgetMs: options.latencyBudgetMs });
		this._cursorRenderer = options.cursorRenderer ?? null;
		this._attach();
	}

	private readonly _cursorRenderer: RealTimeCollaborationSessionOptions['cursorRenderer'] | null;

	async connect(): Promise<void> {
		this._assertAlive();
		this.updateLocalSelection({ broadcast: false });
		await this.client.connect();
	}

	refreshToken(): Promise<CloudServicesConnectResult> {
		this._assertAlive();
		return this.client.refreshToken();
	}

	disconnect(code = 1000, reason = 'closed'): void {
		if (this._destroyed) return;
		this.client.disconnect(code, reason);
	}

	destroy(): void {
		if (this._destroyed) return;
		this._destroyed = true;
		this._detach();
		this._cursorRenderer?.destroy();
		if (this._destroyClientOnDestroy) this.client.destroy();
		else this.client.disconnect(1000, 'real-time-session-destroyed');
		this._optimisticOperations = [];
		this.latency.clear();
	}

	updateLocalSelection(options: { readonly broadcast?: boolean } = {}): void {
		this.client.awareness.updateLocal(selectionToAwarenessUpdate(this.document), {
			broadcast: options.broadcast ?? true,
		});
	}

	getLatencyStats(): RealtimeLatencyStats {
		return this.latency.getStats();
	}

	private _attach(): void {
		this.document.on('change:data', this._handleDocumentChange);
		this.document.selection.on('change:range', this._handleSelectionChange);
		this.client.collaboration.on('operation', this._handleRemoteOperation);
		this.client.collaboration.on('ack', this._handleAck);
		this.client.collaboration.on('pending', this._handlePending);
		this.client.awareness.on('change', this._handleAwarenessChange);
	}

	private _detach(): void {
		this.document.off('change:data', this._handleDocumentChange);
		this.document.selection.off('change:range', this._handleSelectionChange);
		this.client.collaboration.off('operation', this._handleRemoteOperation);
		this.client.collaboration.off('ack', this._handleAck);
		this.client.collaboration.off('pending', this._handlePending);
		this.client.awareness.off('change', this._handleAwarenessChange);
	}

	private _submitChange(payload: model.ChangeDataPayload | undefined): void {
		if (!payload || payload.operations.length === 0) return;
		for (const operation of payload.operations) {
			const serialized = operation.toJSON();
			const message = this.client.collaboration.submitOperation(serialized, {
				baseVersion: serialized.baseVersion,
			});
			this.fire('localOperation', {
				requestId: message.requestId,
				operation: cloneSerializedOperation(serialized),
				submittedAt: this._now(),
			} satisfies RealTimeLocalOperationEvent);
		}
	}

	private _applyRemoteOperation(event: CollaborationRemoteOperationEvent): void {
		const receivedAt = this._now();
		const transformed = this._transformRemoteForOptimisticLocalState(event);
		this._applyingRemote = true;
		try {
			this.document.change(
				writer => {
					for (const serialized of transformed) {
						writer.applyOperation(model.operation.OperationFactory.fromJSON(serialized, this.document));
					}
				},
				{ isUndoable: false },
			);
		} finally {
			this._applyingRemote = false;
		}
		const appliedAt = this._now();
		const latencyMs = appliedAt - receivedAt;
		this.latency.record(latencyMs);
		this.fire('remoteOperation', {
			accepted: event.accepted,
			appliedOperations: transformed,
			receivedAt,
			appliedAt,
			latencyMs,
		} satisfies RealTimeRemoteOperationEvent);
	}

	private _transformRemoteForOptimisticLocalState(
		event: CollaborationRemoteOperationEvent,
	): CollaborationSerializedOperation[] {
		let operations = [cloneSerializedOperation(event.accepted.operation)];
		for (const optimistic of this._optimisticOperations) {
			operations = operations.flatMap(operation =>
				transformSerializedOperation(operation, optimistic.operation, {
					document: this.document,
					localClientId: event.accepted.clientId,
					acceptedClientId: this.client.collaboration.clientId,
				}),
			);
		}
		return operations.map(cloneSerializedOperation);
	}

	private _renderRemoteCursors(): void {
		this._cursorRenderer?.render(this.client.awareness.getRemoteStates());
	}

	private _assertAlive(): void {
		if (this._destroyed) throw new Error('RealTimeCollaborationSession: session is destroyed');
	}
}

export function createCloudServicesRealTimeCollaboration(
	options: RealTimeCloudServicesOptions,
): RealTimeCollaborationSession {
	const { document, cursorRenderer, latencyBudgetMs, submitLocalOperations, collaboration, ...cloudServices } =
		options;
	const client = new CloudServicesClient({
		...cloudServices,
		collaboration: {
			...collaboration,
			document,
		},
	});
	return new RealTimeCollaborationSession({
		document,
		client,
		cursorRenderer,
		now: cloudServices.now,
		latencyBudgetMs,
		submitLocalOperations,
		destroyClientOnDestroy: true,
	});
}

function clonePendingOperations(
	pending: readonly CollaborationQueuedOperation[] | undefined,
): CollaborationQueuedOperation[] {
	return (pending ?? []).map(item => ({
		...item,
		operation: cloneSerializedOperation(item.operation),
	}));
}
