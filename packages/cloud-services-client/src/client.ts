// SPDX-License-Identifier: MIT

import {
	AwarenessProtocol,
	CollaborationClient,
	bindAwarenessToWebSocket,
	type AwarenessWebSocketBridge,
} from '@editor-clone/collaboration-core';
import { JwtTokenManager } from './auth.js';
import { CloudServicesMultiplexSocket } from './socket.js';
import type { CloudServicesClientOptions, CloudServicesConnectResult } from './types.js';

export class CloudServicesClient {
	readonly tokenManager: JwtTokenManager;
	readonly socket: CloudServicesMultiplexSocket;
	readonly collaboration: CollaborationClient;
	readonly awareness: AwarenessProtocol;
	private readonly _options: CloudServicesClientOptions;
	private _awarenessBridge: AwarenessWebSocketBridge | null = null;

	constructor(options: CloudServicesClientOptions) {
		this._options = options;
		this.tokenManager = new JwtTokenManager({
			provider: options.tokenProvider,
			refreshMarginMs: options.tokenRefreshMarginMs,
			now: options.now,
		});
		this.socket = new CloudServicesMultiplexSocket({
			documentId: options.documentId,
			endpoint: options.endpoint,
			tokenManager: this.tokenManager,
			auth: options.auth,
			socketFactory: options.socketFactory,
			autoReconnect: options.autoReconnect,
			reconnectDelayMs: options.reconnectDelayMs,
			autoRefresh: options.autoRefresh,
			setTimeout: options.setTimeout,
			clearTimeout: options.clearTimeout,
		});
		this.collaboration = new CollaborationClient({
			...options.collaboration,
			documentId: options.documentId,
			clientId: options.clientId,
			socket: this.socket,
			now: options.now,
		});
		this.awareness = new AwarenessProtocol({
			...options.awareness,
			clientId: options.clientId,
			user: options.user,
			now: options.now,
		});
	}

	get awarenessBridge(): AwarenessWebSocketBridge | null {
		return this._awarenessBridge;
	}

	async connect(): Promise<CloudServicesConnectResult> {
		this._ensureAwarenessBridge();
		this.collaboration.connect();
		return this.socket.connect('connect');
	}

	async refreshToken(): Promise<CloudServicesConnectResult> {
		this._ensureAwarenessBridge();
		this.collaboration.connect();
		return this.socket.refreshAndReconnect('manual');
	}

	disconnect(code = 1000, reason = 'closed'): void {
		this._awarenessBridge?.destroy();
		this._awarenessBridge = null;
		this.collaboration.disconnect(code, reason);
	}

	destroy(): void {
		this.disconnect(1000, 'destroyed');
		this.collaboration.destroy();
	}

	private _ensureAwarenessBridge(): void {
		if (this._awarenessBridge) return;
		this._awarenessBridge = bindAwarenessToWebSocket(this.awareness, this.socket, {
			announceOnBind: false,
			announceOnOpen: this._options.awarenessBridge?.announceOnConnect ?? true,
			sendRemoveOnDestroy: this._options.awarenessBridge?.sendRemoveOnDisconnect ?? true,
		});
	}
}
