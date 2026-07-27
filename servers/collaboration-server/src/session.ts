// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	assertCollaborationServerMessage,
	cloneAcceptedOperation,
	cloneSerializedOperation,
	transformSerializedOperation,
	type CollaborationAcceptedOperation,
	type CollaborationAckMessage,
	type CollaborationCatchUpMessage,
	type CollaborationClientMessage,
	type CollaborationErrorMessage,
	type CollaborationOperationMessage,
	type CollaborationReadyMessage,
	type CollaborationRemoteOperationMessage,
	type CollaborationSerializedOperation,
	type CollaborationServerMessage,
} from '@editor-clone/collaboration-core';
import type {
	CollaborationApplyResult,
	CollaborationPersistenceAdapter,
	CollaborationSessionConnection,
	CollaborationSessionMessageResult,
	CollaborationSessionOptions,
} from './types.js';
import { CollaborationServerError, toCollaborationServerError } from './errors.js';

const OPERATION_SERIALIZATION_VERSION = 1;
const DEFAULT_SNAPSHOT_EVERY_OPERATIONS = 50;

export class DocumentSession {
	readonly documentId: string;
	readonly serverId: string;
	readonly document: model.Document;
	private readonly _persistence: CollaborationPersistenceAdapter | undefined;
	private readonly _snapshotEveryOperations: number;
	private readonly _now: () => number;
	private readonly _history: CollaborationAcceptedOperation[] = [];
	private readonly _requestLog = new Map<string, readonly CollaborationAcceptedOperation[]>();
	private readonly _connections = new Map<string, CollaborationSessionConnection>();
	private _connectionSequence = 0;
	private _acceptedSinceSnapshot = 0;
	private _snapshotTimer: ReturnType<typeof setInterval> | null = null;

	static async create(options: CollaborationSessionOptions): Promise<DocumentSession> {
		const persisted = await options.persistence?.loadDocument?.(options.documentId);
		return new DocumentSession({
			...options,
			snapshot: persisted?.snapshot ?? options.snapshot,
			operations: persisted?.operations ?? options.operations,
		});
	}

	constructor(options: CollaborationSessionOptions) {
		this.documentId = options.documentId;
		this.serverId = options.serverId ?? 'editor-clone-collaboration-server';
		this._persistence = options.persistence;
		this._snapshotEveryOperations = options.snapshotEveryOperations ?? DEFAULT_SNAPSHOT_EVERY_OPERATIONS;
		this._now = options.now ?? Date.now;
		this.document = createDocument(options);
		for (const accepted of options.operations ?? []) this._loadAcceptedOperation(accepted);
		if (this._persistence && options.snapshotIntervalMs && options.snapshotIntervalMs > 0) {
			this._snapshotTimer = setInterval(() => {
				void this.flushSnapshot();
			}, options.snapshotIntervalMs);
		}
	}

	get version(): number {
		return this.document.version;
	}

	get history(): readonly CollaborationAcceptedOperation[] {
		return this._history.map(cloneAcceptedOperation);
	}

	get connectionCount(): number {
		return this._connections.size;
	}

	addConnection(connection: Omit<CollaborationSessionConnection, 'id'> & { readonly id?: string }): string {
		const id =
			connection.id ??
			`${connection.clientId}:${connection.sessionId ?? 'anonymous'}:${++this._connectionSequence}`;
		this._connections.set(id, { ...connection, id });
		return id;
	}

	removeConnection(connectionId: string): void {
		this._connections.delete(connectionId);
	}

	close(): void {
		if (this._snapshotTimer) clearInterval(this._snapshotTimer);
		this._snapshotTimer = null;
		this._connections.clear();
	}

	handleClientMessage(message: CollaborationClientMessage, connectionId?: string): CollaborationSessionMessageResult {
		try {
			if (message.documentId !== this.documentId) {
				throw new CollaborationServerError(
					'document-mismatch',
					`Message targeted document '${message.documentId}', but this session is '${this.documentId}'`,
				);
			}
			this._refreshConnection(message, connectionId);
			switch (message.kind) {
				case 'hello':
					return this._handleHello(message, connectionId);
				case 'operation':
					return this._messageResultFromApply(this.acceptOperation(message), connectionId);
				case 'catchup':
					return { responses: [this.createCatchUpMessage(message.sinceVersion)], broadcasts: [] };
			}
		} catch (error) {
			const serverError = toCollaborationServerError(error);
			return { responses: [this.createErrorMessage(serverError)], broadcasts: [] };
		}
	}

	acceptOperation(message: CollaborationOperationMessage): CollaborationApplyResult {
		if (message.operation.baseVersion !== message.baseVersion) {
			throw new CollaborationServerError(
				'base-version-mismatch',
				'Operation baseVersion must match message baseVersion',
				{
					details: {
						messageBaseVersion: message.baseVersion,
						operationBaseVersion: message.operation.baseVersion,
					},
				},
			);
		}
		const previous = this._requestLog.get(message.requestId);
		if (previous) return this._applyResultFromAccepted(previous, false);
		if (message.baseVersion > this.version) {
			throw new CollaborationServerError(
				'base-version-ahead',
				`Operation baseVersion ${message.baseVersion} is ahead of server version ${this.version}`,
				{ retryable: true },
			);
		}

		const transformed = this._transformIncomingOperation(message);
		const accepted: CollaborationAcceptedOperation[] = [];
		const operations = transformed.length > 0 ? transformed : [createNoOperation(this.version)];
		operations.forEach((operation, index) => {
			const operationForApply = withBaseVersion(operation, this.version);
			this._applySerializedOperation(operationForApply);
			const acceptedOperation: CollaborationAcceptedOperation = {
				requestId: acceptedRequestId(message.requestId, index, operations.length),
				parentRequestId: acceptedParentRequestId(message, index, operations.length),
				clientId: message.clientId,
				baseVersion: operationForApply.baseVersion,
				operation: cloneSerializedOperation(operationForApply),
				serverVersion: this.version,
			};
			this._history.push(cloneAcceptedOperation(acceptedOperation));
			accepted.push(acceptedOperation);
		});
		this._requestLog.set(message.requestId, accepted.map(cloneAcceptedOperation));
		this._acceptedSinceSnapshot += accepted.length;
		this._persistSnapshotIfDue();
		return this._applyResultFromAccepted(accepted, true);
	}

	createReadyMessage(sessionId?: string): CollaborationReadyMessage {
		return assertCollaborationServerMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'ready',
			documentId: this.documentId,
			clientId: this.serverId,
			sentAt: this._now(),
			serverVersion: this.version,
			sessionId,
		}) as CollaborationReadyMessage;
	}

	createCatchUpMessage(sinceVersion: number): CollaborationCatchUpMessage {
		if (sinceVersion > this.version) {
			throw new CollaborationServerError(
				'catchup-version-ahead',
				`Catch-up version ${sinceVersion} is ahead of server version ${this.version}`,
				{ retryable: true },
			);
		}
		return assertCollaborationServerMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'catchup',
			documentId: this.documentId,
			clientId: this.serverId,
			sentAt: this._now(),
			baseVersion: sinceVersion,
			serverVersion: this.version,
			operations: this._history
				.filter(operation => operation.serverVersion > sinceVersion)
				.map(cloneAcceptedOperation),
		}) as CollaborationCatchUpMessage;
	}

	createErrorMessage(error: CollaborationServerError): CollaborationErrorMessage {
		return assertCollaborationServerMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'error',
			documentId: this.documentId,
			clientId: this.serverId,
			sentAt: this._now(),
			code: error.code,
			message: error.message,
			retryable: error.retryable,
		}) as CollaborationErrorMessage;
	}

	async flushSnapshot(): Promise<void> {
		if (!this._persistence) return;
		await this._persistence.saveSnapshot({
			documentId: this.documentId,
			version: this.version,
			snapshot: this.document.toSnapshot(),
			operations: this.history,
			updatedAt: this._now(),
		});
		this._acceptedSinceSnapshot = 0;
	}

	private _handleHello(
		message: Extract<CollaborationClientMessage, { readonly kind: 'hello' }>,
		connectionId?: string,
	): CollaborationSessionMessageResult {
		const responses: CollaborationServerMessage[] = [
			this.createReadyMessage(message.sessionId),
			this.createCatchUpMessage(message.lastKnownVersion),
		];
		const broadcasts: CollaborationServerMessage[] = [];
		for (const pending of message.pending) {
			const apply = this.acceptOperation({
				type: COLLABORATION_MESSAGE_TYPE,
				schemaVersion: COLLABORATION_PROTOCOL_VERSION,
				kind: 'operation',
				documentId: this.documentId,
				clientId: pending.clientId,
				sentAt: this._now(),
				requestId: pending.requestId,
				parentRequestId: pending.parentRequestId,
				baseVersion: pending.baseVersion,
				operation: pending.operation,
			});
			responses.push(...apply.responses);
			broadcasts.push(...apply.broadcasts);
		}
		this._broadcast(broadcasts, connectionId);
		return { responses, broadcasts };
	}

	private _messageResultFromApply(
		result: CollaborationApplyResult,
		connectionId?: string,
	): CollaborationSessionMessageResult {
		this._broadcast(result.broadcasts, connectionId);
		return { responses: result.responses, broadcasts: result.broadcasts };
	}

	private _applyResultFromAccepted(
		accepted: readonly CollaborationAcceptedOperation[],
		broadcast: boolean,
	): CollaborationApplyResult {
		const responses = accepted.map(operation => this._createAckMessage(operation));
		const broadcasts = broadcast ? accepted.map(operation => this._createRemoteOperationMessage(operation)) : [];
		return { accepted: accepted.map(cloneAcceptedOperation), responses, broadcasts };
	}

	private _createAckMessage(accepted: CollaborationAcceptedOperation): CollaborationAckMessage {
		return assertCollaborationServerMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'ack',
			documentId: this.documentId,
			clientId: accepted.clientId,
			sentAt: this._now(),
			requestId: accepted.requestId,
			parentRequestId: accepted.parentRequestId,
			baseVersion: accepted.baseVersion,
			serverVersion: accepted.serverVersion,
			operation: accepted.operation,
		}) as CollaborationAckMessage;
	}

	private _createRemoteOperationMessage(
		accepted: CollaborationAcceptedOperation,
	): CollaborationRemoteOperationMessage {
		return assertCollaborationServerMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'operation',
			documentId: this.documentId,
			clientId: accepted.clientId,
			sentAt: this._now(),
			requestId: accepted.requestId,
			parentRequestId: accepted.parentRequestId,
			baseVersion: accepted.baseVersion,
			serverVersion: accepted.serverVersion,
			operation: accepted.operation,
		}) as CollaborationRemoteOperationMessage;
	}

	private _transformIncomingOperation(message: CollaborationOperationMessage): CollaborationSerializedOperation[] {
		let operations = [cloneSerializedOperation(message.operation)];
		for (const accepted of this._history) {
			if (accepted.serverVersion <= message.baseVersion) continue;
			const next: CollaborationSerializedOperation[] = [];
			for (const operation of operations) {
				next.push(
					...transformSerializedOperation(operation, accepted.operation, {
						document: this.document,
						localClientId: message.clientId,
						acceptedClientId: accepted.clientId,
					}),
				);
			}
			operations = next;
		}
		return operations;
	}

	private _applySerializedOperation(operation: CollaborationSerializedOperation): void {
		this.document.change(
			writer => {
				writer.applyOperation(model.operation.OperationFactory.fromJSON(operation, this.document));
			},
			{ isUndoable: false },
		);
	}

	private _loadAcceptedOperation(accepted: CollaborationAcceptedOperation): void {
		if (accepted.serverVersion > this.version)
			this._applySerializedOperation(withBaseVersion(accepted.operation, this.version));
		const normalized: CollaborationAcceptedOperation = {
			...accepted,
			operation: cloneSerializedOperation(accepted.operation),
		};
		this._history.push(normalized);
		const requestKey = normalized.parentRequestId ?? normalized.requestId;
		this._requestLog.set(requestKey, [
			...(this._requestLog.get(requestKey) ?? []),
			cloneAcceptedOperation(normalized),
		]);
	}

	private _broadcast(messages: readonly CollaborationServerMessage[], originConnectionId?: string): void {
		for (const [connectionId, connection] of this._connections) {
			if (connectionId === originConnectionId) continue;
			for (const message of messages) connection.send(message);
		}
	}

	private _refreshConnection(message: CollaborationClientMessage, connectionId?: string): void {
		if (!connectionId) return;
		const connection = this._connections.get(connectionId);
		if (!connection) return;
		if (connection.clientId === message.clientId) return;
		this._connections.set(connectionId, { ...connection, clientId: message.clientId });
	}

	private _persistSnapshotIfDue(): void {
		if (!this._persistence) return;
		if (this._acceptedSinceSnapshot < this._snapshotEveryOperations) return;
		void this.flushSnapshot();
	}
}

function createDocument(options: CollaborationSessionOptions): model.Document {
	if (options.document) return options.document;
	if (options.snapshot)
		return model.Document.replay(
			options.snapshot,
			(options.operations ?? []).map(item => item.operation),
		);
	const document = new model.Document();
	document.createRoot('$root', 'main');
	return document;
}

function withBaseVersion(
	operation: CollaborationSerializedOperation,
	baseVersion: number,
): CollaborationSerializedOperation {
	return cloneSerializedOperation({ ...operation, baseVersion } as CollaborationSerializedOperation);
}

function createNoOperation(baseVersion: number): CollaborationSerializedOperation {
	return { __type: 'noop', schemaVersion: OPERATION_SERIALIZATION_VERSION, baseVersion };
}

function acceptedRequestId(requestId: string, index: number, operationCount: number): string {
	if (operationCount === 1 || index === 0) return requestId;
	return `${requestId}:${index + 1}`;
}

function acceptedParentRequestId(
	message: CollaborationOperationMessage,
	index: number,
	operationCount: number,
): string | undefined {
	if (operationCount === 1 || index === 0) return message.parentRequestId;
	return message.requestId;
}
