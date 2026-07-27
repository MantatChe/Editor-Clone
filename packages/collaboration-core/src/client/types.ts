// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';
import type { Options as ReconnectingWebSocketOptions, UrlProvider } from 'reconnecting-websocket';

export const COLLABORATION_PROTOCOL_VERSION = 1;
export const COLLABORATION_MESSAGE_TYPE = 'editor-clone:collaboration';

export type CollaborationConnectionState =
	| 'idle'
	| 'connecting'
	| 'connected'
	| 'reconnecting'
	| 'disconnected'
	| 'failed';
export type CollaborationClientMessageKind = 'hello' | 'operation' | 'catchup';
export type CollaborationServerMessageKind = 'ready' | 'ack' | 'operation' | 'catchup' | 'error';
export type CollaborationMessageKind = CollaborationClientMessageKind | CollaborationServerMessageKind;
export type CollaborationSerializedOperation = model.operation.SerializedOperation;

export interface CollaborationMessageBase {
	readonly type: typeof COLLABORATION_MESSAGE_TYPE;
	readonly schemaVersion: typeof COLLABORATION_PROTOCOL_VERSION;
	readonly kind: CollaborationMessageKind;
	readonly documentId: string;
	readonly clientId: string;
	readonly sentAt: number;
}

export interface CollaborationPendingWireOperation {
	readonly requestId: string;
	readonly parentRequestId?: string;
	readonly clientId: string;
	readonly baseVersion: number;
	readonly operation: CollaborationSerializedOperation;
}

export interface CollaborationAcceptedOperation extends CollaborationPendingWireOperation {
	readonly serverVersion: number;
}

export interface CollaborationHelloMessage extends CollaborationMessageBase {
	readonly kind: 'hello';
	readonly sessionId: string;
	readonly lastKnownVersion: number;
	readonly pending: readonly CollaborationPendingWireOperation[];
}

export interface CollaborationOperationMessage extends CollaborationMessageBase {
	readonly kind: 'operation';
	readonly requestId: string;
	readonly parentRequestId?: string;
	readonly baseVersion: number;
	readonly operation: CollaborationSerializedOperation;
}

export interface CollaborationCatchUpRequestMessage extends CollaborationMessageBase {
	readonly kind: 'catchup';
	readonly sinceVersion: number;
}

export type CollaborationClientMessage =
	| CollaborationHelloMessage
	| CollaborationOperationMessage
	| CollaborationCatchUpRequestMessage;

export interface CollaborationReadyMessage extends CollaborationMessageBase {
	readonly kind: 'ready';
	readonly serverVersion: number;
	readonly sessionId?: string;
}

export interface CollaborationAckMessage extends CollaborationMessageBase {
	readonly kind: 'ack';
	readonly requestId: string;
	readonly parentRequestId?: string;
	readonly baseVersion: number;
	readonly serverVersion: number;
	readonly operation?: CollaborationSerializedOperation;
}

export interface CollaborationRemoteOperationMessage extends CollaborationMessageBase {
	readonly kind: 'operation';
	readonly requestId?: string;
	readonly parentRequestId?: string;
	readonly baseVersion: number;
	readonly serverVersion: number;
	readonly operation: CollaborationSerializedOperation;
}

export interface CollaborationCatchUpMessage extends CollaborationMessageBase {
	readonly kind: 'catchup';
	readonly baseVersion: number;
	readonly serverVersion: number;
	readonly operations: readonly CollaborationAcceptedOperation[];
}

export interface CollaborationErrorMessage extends CollaborationMessageBase {
	readonly kind: 'error';
	readonly code: string;
	readonly message: string;
	readonly retryable?: boolean;
}

export type CollaborationServerMessage =
	| CollaborationReadyMessage
	| CollaborationAckMessage
	| CollaborationRemoteOperationMessage
	| CollaborationCatchUpMessage
	| CollaborationErrorMessage;

export type CollaborationMessage = CollaborationClientMessage | CollaborationServerMessage;

export interface CollaborationQueuedOperation extends CollaborationPendingWireOperation {
	readonly submittedAt: number;
	readonly attempts: number;
}

export type CollaborationOperationTransformer = (
	pending: CollaborationQueuedOperation,
	accepted: CollaborationAcceptedOperation,
) => readonly CollaborationSerializedOperation[];

export interface CollaborationSubmitOperationOptions {
	readonly requestId?: string;
	readonly parentRequestId?: string;
	readonly baseVersion?: number;
	readonly broadcast?: boolean;
}

export interface CollaborationWebSocketLike {
	readonly readyState?: number;
	send(data: string): void;
	close?(code?: number, reason?: string): void;
	addEventListener?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
	removeEventListener?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
	on?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
	off?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
}

export type CollaborationSocketFactory = (
	url: UrlProvider,
	protocols: string | string[] | undefined,
	options: ReconnectingWebSocketOptions | undefined,
) => CollaborationWebSocketLike;

export interface CollaborationClientOptions {
	readonly documentId: string;
	readonly url?: UrlProvider;
	readonly socket?: CollaborationWebSocketLike;
	readonly createSocket?: CollaborationSocketFactory;
	readonly socketProtocols?: string | string[];
	readonly reconnectingWebSocketOptions?: ReconnectingWebSocketOptions;
	readonly clientId?: string;
	readonly sessionId?: string;
	readonly baseVersion?: number;
	readonly document?: model.Document;
	readonly transformOperations?: CollaborationOperationTransformer;
	readonly idFactory?: () => string;
	readonly now?: () => number;
	readonly catchUpOnOpen?: boolean;
}

export interface CollaborationAckEvent {
	readonly accepted: CollaborationAcceptedOperation;
	readonly baseVersion: number;
	readonly pending: readonly CollaborationQueuedOperation[];
}

export interface CollaborationRemoteOperationEvent {
	readonly accepted: CollaborationAcceptedOperation;
	readonly baseVersion: number;
	readonly pending: readonly CollaborationQueuedOperation[];
}

export interface CollaborationReadyEvent {
	readonly serverVersion: number;
	readonly sessionId?: string;
}

export interface CollaborationErrorEvent {
	readonly code: string;
	readonly message: string;
	readonly retryable: boolean;
}
