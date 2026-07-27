// SPDX-License-Identifier: MIT

import { nanoid } from 'nanoid';
import ReconnectingWebSocket from 'reconnecting-websocket';
import { Observable } from '@editor-clone/utils';
import {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	type CollaborationAcceptedOperation,
	type CollaborationAckEvent,
	type CollaborationAckMessage,
	type CollaborationCatchUpMessage,
	type CollaborationCatchUpRequestMessage,
	type CollaborationClientMessage,
	type CollaborationClientOptions,
	type CollaborationConnectionState,
	type CollaborationErrorEvent,
	type CollaborationErrorMessage,
	type CollaborationHelloMessage,
	type CollaborationOperationMessage,
	type CollaborationOperationTransformer,
	type CollaborationPendingWireOperation,
	type CollaborationQueuedOperation,
	type CollaborationReadyEvent,
	type CollaborationReadyMessage,
	type CollaborationRemoteOperationEvent,
	type CollaborationRemoteOperationMessage,
	type CollaborationSerializedOperation,
	type CollaborationSubmitOperationOptions,
	type CollaborationWebSocketLike,
} from './types.js';
import { createDocumentOperationTransformer, cloneOperationTransformer } from './transform.js';
import {
	assertCollaborationClientMessage,
	assertCollaborationServerMessage,
	cloneAcceptedOperation,
	cloneQueuedWireOperation,
	cloneSerializedOperation,
	decodeCollaborationMessage,
	encodeCollaborationMessage,
} from './validation.js';

const OPEN_READY_STATE = 1;
const SKIP_NON_COLLABORATION_PAYLOAD = Symbol('skipNonCollaborationPayload');

export class CollaborationClient extends Observable {
	readonly clientId: string;
	readonly documentId: string;
	readonly sessionId: string;
	private readonly _now: () => number;
	private readonly _idFactory: () => string;
	private readonly _catchUpOnOpen: boolean;
	private readonly _transformOperations: CollaborationOperationTransformer;
	private readonly _options: CollaborationClientOptions;
	private _socket: CollaborationWebSocketLike | null = null;
	private _baseVersion: number;
	private _destroyed = false;
	private _manualClose = false;
	private _hasOpened = false;
	private _pending: CollaborationQueuedOperation[] = [];

	private readonly _handleOpen = (): void => {
		if (this._destroyed) return;
		this._hasOpened = true;
		this._manualClose = false;
		this._setConnectionState('connected');
		this.send(this.createHelloMessage());
		if (this._catchUpOnOpen) this.send(this.createCatchUpRequestMessage());
	};

	private readonly _handleClose = (): void => {
		if (this._destroyed || this._manualClose) {
			this._setConnectionState('disconnected');
			return;
		}
		this._setConnectionState(this._hasOpened ? 'reconnecting' : 'disconnected');
	};

	private readonly _handleError = (_event: unknown): void => {
		if (this._destroyed) return;
		this._setConnectionState('failed');
	};

	private readonly _handleMessage = (event: unknown): void => {
		if (this._destroyed) return;
		const payload = extractCollaborationPayload(extractMessageData(event));
		if (payload === SKIP_NON_COLLABORATION_PAYLOAD) return;
		this.receiveMessage(payload);
	};

	constructor(options: CollaborationClientOptions) {
		super();
		this._options = options;
		this.documentId = options.documentId;
		this.clientId = options.clientId ?? options.idFactory?.() ?? nanoid();
		this.sessionId = options.sessionId ?? options.idFactory?.() ?? nanoid();
		this._baseVersion = options.baseVersion ?? 0;
		this._now = options.now ?? Date.now;
		this._idFactory = options.idFactory ?? nanoid;
		this._catchUpOnOpen = options.catchUpOnOpen ?? true;
		this._transformOperations =
			options.transformOperations ??
			(options.document
				? createDocumentOperationTransformer(options.document, this.clientId)
				: cloneOperationTransformer());
		this.set('connectionState', 'idle', { silent: true });
	}

	get connectionState(): CollaborationConnectionState {
		return this.get('connectionState') as CollaborationConnectionState;
	}

	get baseVersion(): number {
		return this._baseVersion;
	}

	get pending(): readonly CollaborationQueuedOperation[] {
		return this._pending.map(cloneQueuedOperation);
	}

	connect(): void {
		if (this._destroyed) throw new Error('CollaborationClient.connect: client is destroyed');
		if (this._socket) return;
		this._manualClose = false;
		this._setConnectionState(this._hasOpened ? 'reconnecting' : 'connecting');
		this._socket = this._createSocket();
		this._attachSocket(this._socket);
		if (this._socket.readyState === OPEN_READY_STATE) this._handleOpen();
	}

	disconnect(code?: number, reason?: string): void {
		this._manualClose = true;
		if (this._socket) {
			this._detachSocket(this._socket);
			this._socket.close?.(code, reason);
			this._socket = null;
		}
		this._setConnectionState('disconnected');
	}

	destroy(): void {
		if (this._destroyed) return;
		this.disconnect(1000, 'destroyed');
		this._pending = [];
		this._destroyed = true;
	}

	submitOperation(
		operation: CollaborationSerializedOperation,
		options: CollaborationSubmitOperationOptions = {},
	): CollaborationOperationMessage {
		const item: CollaborationQueuedOperation = {
			requestId: options.requestId ?? this._idFactory(),
			parentRequestId: options.parentRequestId,
			clientId: this.clientId,
			baseVersion: options.baseVersion ?? operation.baseVersion,
			operation: cloneSerializedOperation(operation),
			submittedAt: this._now(),
			attempts: 0,
		};
		this._pending.push(item);
		const message = this._operationMessageFromQueue(item);
		if (options.broadcast ?? true) this._sendOperationMessage(item, message);
		this.fire('pending', this.pending);
		return message;
	}

	createHelloMessage(): CollaborationHelloMessage {
		return assertCollaborationClientMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'hello',
			documentId: this.documentId,
			clientId: this.clientId,
			sentAt: this._now(),
			sessionId: this.sessionId,
			lastKnownVersion: this._baseVersion,
			pending: this._pending.map(toWirePendingOperation),
		}) as CollaborationHelloMessage;
	}

	createCatchUpRequestMessage(): CollaborationCatchUpRequestMessage {
		return assertCollaborationClientMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'catchup',
			documentId: this.documentId,
			clientId: this.clientId,
			sentAt: this._now(),
			sinceVersion: this._baseVersion,
		}) as CollaborationCatchUpRequestMessage;
	}

	receiveMessage(input: unknown): void {
		const message = assertCollaborationServerMessage(decodeCollaborationMessage(input));
		if (message.documentId !== this.documentId) return;
		switch (message.kind) {
			case 'ready':
				this._applyReady(message);
				return;
			case 'ack':
				this._applyAck(message);
				return;
			case 'operation':
				this._applyRemoteOperation(message);
				return;
			case 'catchup':
				this._applyCatchUp(message);
				return;
			case 'error':
				this._applyError(message);
				return;
		}
	}

	send(message: CollaborationClientMessage): boolean {
		if (!this._socket) return false;
		if (this._socket.readyState !== undefined && this._socket.readyState !== OPEN_READY_STATE) return false;
		this._socket.send(encodeCollaborationMessage(message));
		return true;
	}

	private _createSocket(): CollaborationWebSocketLike {
		if (this._options.socket) return this._options.socket;
		if (!this._options.url) throw new Error('CollaborationClient.connect: url or socket is required');
		if (this._options.createSocket) {
			return this._options.createSocket(
				this._options.url,
				this._options.socketProtocols,
				this._options.reconnectingWebSocketOptions,
			);
		}
		return new ReconnectingWebSocket(
			this._options.url,
			this._options.socketProtocols,
			this._options.reconnectingWebSocketOptions,
		) as CollaborationWebSocketLike;
	}

	private _attachSocket(socket: CollaborationWebSocketLike): void {
		addSocketListener(socket, 'open', this._handleOpen);
		addSocketListener(socket, 'close', this._handleClose);
		addSocketListener(socket, 'error', this._handleError);
		addSocketListener(socket, 'message', this._handleMessage);
	}

	private _detachSocket(socket: CollaborationWebSocketLike): void {
		removeSocketListener(socket, 'open', this._handleOpen);
		removeSocketListener(socket, 'close', this._handleClose);
		removeSocketListener(socket, 'error', this._handleError);
		removeSocketListener(socket, 'message', this._handleMessage);
	}

	private _sendOperationMessage(item: CollaborationQueuedOperation, message: CollaborationOperationMessage): void {
		if (this.send(message)) {
			this._replacePendingItem(item.requestId, { ...item, attempts: item.attempts + 1 });
		}
	}

	private _operationMessageFromQueue(item: CollaborationQueuedOperation): CollaborationOperationMessage {
		return assertCollaborationClientMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'operation',
			documentId: this.documentId,
			clientId: this.clientId,
			sentAt: this._now(),
			requestId: item.requestId,
			parentRequestId: item.parentRequestId,
			baseVersion: item.baseVersion,
			operation: item.operation,
		}) as CollaborationOperationMessage;
	}

	private _applyReady(message: CollaborationReadyMessage): void {
		this._baseVersion = Math.max(this._baseVersion, message.serverVersion);
		this.fire('ready', {
			serverVersion: message.serverVersion,
			sessionId: message.sessionId,
		} satisfies CollaborationReadyEvent);
	}

	private _applyAck(message: CollaborationAckMessage): void {
		const index = this._pending.findIndex(
			item => item.requestId === message.requestId || item.parentRequestId === message.requestId,
		);
		const item = index >= 0 ? this._pending[index]! : null;
		if (index >= 0) this._pending.splice(index, 1);
		const accepted = toAcceptedOperation(message, item?.operation);
		this._baseVersion = Math.max(this._baseVersion, message.serverVersion);
		this._transformPendingQueue(accepted);
		this.fire('ack', {
			accepted: cloneAcceptedOperation(accepted),
			baseVersion: this._baseVersion,
			pending: this.pending,
		} satisfies CollaborationAckEvent);
		this.fire('pending', this.pending);
	}

	private _applyRemoteOperation(message: CollaborationRemoteOperationMessage): void {
		if (message.clientId === this.clientId) return;
		const accepted = toAcceptedOperation(message);
		this._baseVersion = Math.max(this._baseVersion, message.serverVersion);
		this._transformPendingQueue(accepted);
		this.fire('operation', {
			accepted: cloneAcceptedOperation(accepted),
			baseVersion: this._baseVersion,
			pending: this.pending,
		} satisfies CollaborationRemoteOperationEvent);
		this.fire('pending', this.pending);
	}

	private _applyCatchUp(message: CollaborationCatchUpMessage): void {
		for (const accepted of message.operations) {
			if (accepted.clientId === this.clientId) continue;
			this._transformPendingQueue(accepted);
			this.fire('operation', {
				accepted: cloneAcceptedOperation(accepted),
				baseVersion: accepted.serverVersion,
				pending: this.pending,
			} satisfies CollaborationRemoteOperationEvent);
		}
		this._baseVersion = Math.max(this._baseVersion, message.serverVersion);
		this.fire('pending', this.pending);
	}

	private _applyError(message: CollaborationErrorMessage): void {
		this._setConnectionState(message.retryable ? 'reconnecting' : 'failed');
		this.fire('error', {
			code: message.code,
			message: message.message,
			retryable: message.retryable ?? false,
		} satisfies CollaborationErrorEvent);
	}

	private _transformPendingQueue(accepted: CollaborationAcceptedOperation): void {
		const next: CollaborationQueuedOperation[] = [];
		for (const item of this._pending) {
			const transformed = this._transformOperations(item, accepted);
			transformed.forEach((operation, index) => {
				next.push({
					...item,
					requestId: transformed.length === 1 ? item.requestId : `${item.requestId}:${index + 1}`,
					parentRequestId: transformed.length === 1 ? item.parentRequestId : item.requestId,
					baseVersion: operation.baseVersion,
					operation: cloneSerializedOperation(operation),
				});
			});
		}
		this._pending = next;
	}

	private _replacePendingItem(requestId: string, next: CollaborationQueuedOperation): void {
		const index = this._pending.findIndex(item => item.requestId === requestId);
		if (index >= 0) this._pending[index] = next;
	}

	private _setConnectionState(state: CollaborationConnectionState): void {
		this.set('connectionState', state);
	}
}

function toAcceptedOperation(
	message: CollaborationAckMessage | CollaborationRemoteOperationMessage,
	fallbackOperation?: CollaborationSerializedOperation,
): CollaborationAcceptedOperation {
	const operation = message.operation ?? fallbackOperation;
	if (!operation)
		throw new Error('CollaborationClient: ack message did not include an operation and no pending item matched');
	return {
		requestId:
			'requestId' in message && message.requestId
				? message.requestId
				: `${message.clientId}:${message.serverVersion}`,
		parentRequestId: message.parentRequestId,
		clientId: message.clientId,
		baseVersion: message.baseVersion,
		serverVersion: message.serverVersion,
		operation: cloneSerializedOperation(operation),
	};
}

function toWirePendingOperation(item: CollaborationQueuedOperation): CollaborationPendingWireOperation {
	return cloneQueuedWireOperation(item);
}

function cloneQueuedOperation(item: CollaborationQueuedOperation): CollaborationQueuedOperation {
	return {
		...item,
		operation: cloneSerializedOperation(item.operation),
	};
}

function addSocketListener(
	socket: CollaborationWebSocketLike,
	type: 'message' | 'open' | 'close' | 'error',
	listener: (event: unknown) => void,
): void {
	if (socket.addEventListener) {
		socket.addEventListener(type, listener);
		return;
	}
	socket.on?.(type, listener);
}

function removeSocketListener(
	socket: CollaborationWebSocketLike,
	type: 'message' | 'open' | 'close' | 'error',
	listener: (event: unknown) => void,
): void {
	if (socket.removeEventListener) {
		socket.removeEventListener(type, listener);
		return;
	}
	socket.off?.(type, listener);
}

function extractMessageData(event: unknown): unknown {
	if (typeof event === 'object' && event !== null && 'data' in event) {
		return (event as { readonly data: unknown }).data;
	}
	return event;
}

function extractCollaborationPayload(input: unknown): unknown | typeof SKIP_NON_COLLABORATION_PAYLOAD {
	if (typeof input === 'string') {
		try {
			return filterParsedPayload(JSON.parse(input) as unknown);
		} catch {
			return input;
		}
	}
	return filterParsedPayload(input);
}

function filterParsedPayload(input: unknown): unknown | typeof SKIP_NON_COLLABORATION_PAYLOAD {
	if (typeof input === 'object' && input !== null && 'type' in input) {
		const type = (input as { readonly type: unknown }).type;
		if (type !== COLLABORATION_MESSAGE_TYPE) return SKIP_NON_COLLABORATION_PAYLOAD;
	}
	return input;
}
