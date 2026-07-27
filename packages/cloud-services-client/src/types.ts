// SPDX-License-Identifier: MIT

import type {
	AwarenessProtocol,
	AwarenessProtocolOptions,
	AwarenessWebSocketBridge,
	CollaborationClient,
	CollaborationClientOptions,
	CollaborationWebSocketLike,
} from '@editor-clone/collaboration-core';

export type CloudServicesTokenReason = 'connect' | 'reconnect' | 'refresh' | 'manual';

export interface CloudServicesToken {
	/** Opaque bearer/JWT string issued by the integrator backend. */
	readonly value: string;
	/** Milliseconds since Unix epoch. Missing means the token is non-expiring for this client session. */
	readonly expiresAt?: number;
	readonly tokenType?: 'Bearer' | string;
}

export interface CloudServicesTokenRequest {
	readonly reason: CloudServicesTokenReason;
	readonly previousToken?: CloudServicesToken;
}

export type CloudServicesTokenProvider = (
	request: CloudServicesTokenRequest,
) => CloudServicesToken | Promise<CloudServicesToken>;

export interface CloudServicesTokenManagerOptions {
	readonly provider: CloudServicesTokenProvider;
	readonly refreshMarginMs?: number;
	readonly now?: () => number;
}

export interface CloudServicesAuthOptions {
	/** Query string is the browser-compatible default because WebSocket headers cannot be set directly. */
	readonly placement?: 'query' | 'protocol' | 'none';
	readonly queryParam?: string;
	readonly protocolPrefix?: string;
	readonly protocols?: readonly string[];
}

export type CloudServicesEndpointProvider = (request: {
	readonly documentId: string;
	readonly token: CloudServicesToken;
}) => string | URL;

export interface CloudServicesNativeSocketLike {
	readonly readyState?: number;
	send(data: string): void;
	close(code?: number, reason?: string): void;
	addEventListener?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
	removeEventListener?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
	on?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
	off?(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void;
}

export type CloudServicesSocketFactory = (
	url: string,
	protocols: readonly string[] | undefined,
) => CloudServicesNativeSocketLike;

export type CloudServicesSocketEventType = 'message' | 'open' | 'close' | 'error';

export type CloudServicesSocketListener = (event: unknown) => void;

export interface CloudServicesMultiplexSocketOptions {
	readonly documentId: string;
	readonly endpoint: string | URL | CloudServicesEndpointProvider;
	readonly tokenManager: CloudServicesTokenManager;
	readonly auth?: CloudServicesAuthOptions;
	readonly socketFactory?: CloudServicesSocketFactory;
	readonly autoReconnect?: boolean;
	readonly reconnectDelayMs?: number;
	readonly autoRefresh?: boolean;
	readonly setTimeout?: (handler: () => void, timeout: number) => unknown;
	readonly clearTimeout?: (handle: unknown) => void;
}

export interface CloudServicesClientOptions {
	readonly documentId: string;
	readonly endpoint: string | URL | CloudServicesEndpointProvider;
	readonly tokenProvider: CloudServicesTokenProvider;
	readonly tokenRefreshMarginMs?: number;
	readonly auth?: CloudServicesAuthOptions;
	readonly socketFactory?: CloudServicesSocketFactory;
	readonly now?: () => number;
	readonly setTimeout?: (handler: () => void, timeout: number) => unknown;
	readonly clearTimeout?: (handle: unknown) => void;
	readonly autoReconnect?: boolean;
	readonly reconnectDelayMs?: number;
	readonly autoRefresh?: boolean;
	readonly clientId: string;
	readonly user: AwarenessProtocolOptions['user'];
	readonly awareness?: Omit<AwarenessProtocolOptions, 'clientId' | 'user' | 'now'>;
	readonly awarenessBridge?: {
		readonly announceOnConnect?: boolean;
		readonly sendRemoveOnDisconnect?: boolean;
	};
	readonly collaboration?: Omit<
		CollaborationClientOptions,
		'documentId' | 'clientId' | 'socket' | 'url' | 'createSocket' | 'now'
	>;
}

export interface CloudServicesConnectResult {
	readonly token: CloudServicesToken;
	readonly url: string;
}

export interface CloudServicesClientParts {
	readonly tokenManager: CloudServicesTokenManager;
	readonly socket: CollaborationWebSocketLike;
	readonly collaboration: CollaborationClient;
	readonly awareness: AwarenessProtocol;
	readonly awarenessBridge: AwarenessWebSocketBridge | null;
}

export interface CloudServicesTokenManager {
	readonly currentToken: CloudServicesToken | null;
	getToken(reason?: CloudServicesTokenReason): Promise<CloudServicesToken>;
	refresh(reason?: CloudServicesTokenReason): Promise<CloudServicesToken>;
	isTokenUsable(token: CloudServicesToken | null): boolean;
	getRefreshDelayMs(token: CloudServicesToken | null): number | null;
}
