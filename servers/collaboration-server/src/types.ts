// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';
import type {
	CollaborationAcceptedOperation,
	CollaborationClientMessage,
	CollaborationServerMessage,
} from '@editor-clone/collaboration-core';
import type { FastifyInstance } from 'fastify';
import type { Logger } from 'pino';

export interface CollaborationPersistedDocument {
	readonly snapshot: model.DocumentSnapshot;
	/** Operations accepted after the persisted snapshot version. */
	readonly operations?: readonly CollaborationAcceptedOperation[];
}

export interface CollaborationSnapshotRecord {
	readonly documentId: string;
	readonly version: number;
	readonly snapshot: model.DocumentSnapshot;
	/** Full in-memory journal retained by the session when the snapshot was taken. */
	readonly operations: readonly CollaborationAcceptedOperation[];
	readonly updatedAt: number;
}

export interface CollaborationPersistenceAdapter {
	loadDocument?(
		documentId: string,
	): Promise<CollaborationPersistedDocument | null> | CollaborationPersistedDocument | null;
	saveSnapshot(record: CollaborationSnapshotRecord): Promise<void> | void;
}

export interface CollaborationSessionOptions {
	readonly documentId: string;
	readonly serverId?: string;
	readonly document?: model.Document;
	readonly snapshot?: model.DocumentSnapshot;
	readonly operations?: readonly CollaborationAcceptedOperation[];
	readonly persistence?: CollaborationPersistenceAdapter;
	readonly snapshotEveryOperations?: number;
	readonly snapshotIntervalMs?: number;
	readonly now?: () => number;
	readonly logger?: Logger;
}

export interface CollaborationSessionConnection {
	readonly id: string;
	readonly clientId: string;
	readonly sessionId?: string;
	send(message: CollaborationServerMessage): void;
}

export interface CollaborationApplyResult {
	readonly accepted: readonly CollaborationAcceptedOperation[];
	readonly responses: readonly CollaborationServerMessage[];
	readonly broadcasts: readonly CollaborationServerMessage[];
}

export interface CollaborationSessionMessageResult {
	readonly responses: readonly CollaborationServerMessage[];
	readonly broadcasts: readonly CollaborationServerMessage[];
}

export interface CollaborationServerControllerOptions {
	readonly serverId?: string;
	readonly persistence?: CollaborationPersistenceAdapter;
	readonly snapshotEveryOperations?: number;
	readonly snapshotIntervalMs?: number;
	readonly now?: () => number;
	readonly logger?: Logger;
}

export interface CollaborationServerSocketLike {
	readonly readyState?: number;
	send(data: string): void;
	close?(code?: number, reason?: string): void;
	on?(event: 'message' | 'close' | 'error', listener: (...args: unknown[]) => void): void;
	off?(event: 'message' | 'close' | 'error', listener: (...args: unknown[]) => void): void;
	addEventListener?(event: 'message' | 'close' | 'error', listener: (event: unknown) => void): void;
	removeEventListener?(event: 'message' | 'close' | 'error', listener: (event: unknown) => void): void;
}

export interface CollaborationFastifyServerOptions extends CollaborationServerControllerOptions {
	readonly path?: string;
	readonly healthPath?: string;
	readonly controller?: CollaborationServerControllerLike;
}

export interface CollaborationServerControllerLike {
	readonly documentIds: readonly string[];
	getSession(documentId: string): Promise<CollaborationSessionLike>;
	acceptSocket(documentId: string, socket: CollaborationServerSocketLike): Promise<void> | void;
	close(): Promise<void> | void;
}

export interface CollaborationSessionLike {
	readonly documentId: string;
	readonly version: number;
	addConnection(connection: Omit<CollaborationSessionConnection, 'id'> & { readonly id?: string }): string;
	removeConnection(connectionId: string): void;
	handleClientMessage(message: CollaborationClientMessage, connectionId?: string): CollaborationSessionMessageResult;
	flushSnapshot(): Promise<void>;
	close(): void;
}

export interface CollaborationFastifyServer {
	readonly app: FastifyInstance;
	readonly controller: CollaborationServerControllerLike;
}
