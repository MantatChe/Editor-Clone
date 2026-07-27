// SPDX-License-Identifier: MIT

import { CloudServicesClientError } from './errors.js';
import { createAuthenticatedProtocols, createAuthenticatedWebSocketUrl } from './auth.js';
import type {
	CloudServicesConnectResult,
	CloudServicesMultiplexSocketOptions,
	CloudServicesNativeSocketLike,
	CloudServicesSocketEventType,
	CloudServicesSocketFactory,
	CloudServicesSocketListener,
	CloudServicesToken,
	CloudServicesTokenReason,
} from './types.js';

const CONNECTING_READY_STATE = 0;
const OPEN_READY_STATE = 1;
const CLOSED_READY_STATE = 3;
const DEFAULT_RECONNECT_DELAY_MS = 250;

interface NativeHandlers {
	readonly open: CloudServicesSocketListener;
	readonly message: CloudServicesSocketListener;
	readonly close: CloudServicesSocketListener;
	readonly error: CloudServicesSocketListener;
}

export class CloudServicesMultiplexSocket {
	private readonly _options: CloudServicesMultiplexSocketOptions;
	private readonly _socketFactory: CloudServicesSocketFactory;
	private readonly _setTimeout: (handler: () => void, timeout: number) => unknown;
	private readonly _clearTimeout: (handle: unknown) => void;
	private readonly _listeners = new Map<CloudServicesSocketEventType, Set<CloudServicesSocketListener>>();
	private _native: CloudServicesNativeSocketLike | null = null;
	private _handlers: NativeHandlers | null = null;
	private _readyState = CLOSED_READY_STATE;
	private _manualClose = false;
	private _refreshTimer: unknown = null;
	private _reconnectTimer: unknown = null;
	private _currentToken: CloudServicesToken | null = null;
	private _currentUrl: string | null = null;
	private _lifecycleId = 0;

	constructor(options: CloudServicesMultiplexSocketOptions) {
		this._options = options;
		this._socketFactory = options.socketFactory ?? createDefaultSocket;
		this._setTimeout = options.setTimeout ?? ((handler, timeout) => setTimeout(handler, timeout));
		this._clearTimeout = options.clearTimeout ?? (handle => clearTimeout(handle as ReturnType<typeof setTimeout>));
	}

	get readyState(): number {
		return this._native?.readyState ?? this._readyState;
	}

	get currentToken(): CloudServicesToken | null {
		return this._currentToken ? { ...this._currentToken } : null;
	}

	get currentUrl(): string | null {
		return this._currentUrl;
	}

	async connect(reason: CloudServicesTokenReason = 'connect'): Promise<CloudServicesConnectResult> {
		if (
			(this.readyState === OPEN_READY_STATE || this.readyState === CONNECTING_READY_STATE) &&
			this._currentToken &&
			this._currentUrl
		) {
			return { token: { ...this._currentToken }, url: this._currentUrl };
		}
		this._manualClose = false;
		const lifecycleId = ++this._lifecycleId;
		this._clearReconnectTimer();
		const token = await this._options.tokenManager.getToken(reason);
		this._assertLifecycleActive(lifecycleId);
		return this._openWithToken(token);
	}

	async refreshAndReconnect(reason: CloudServicesTokenReason = 'refresh'): Promise<CloudServicesConnectResult> {
		const lifecycleId = this._lifecycleId;
		const token = await this._options.tokenManager.refresh(reason);
		this._assertLifecycleActive(lifecycleId);
		this._replaceNativeSocket({ code: 4001, reason: 'auth-refresh', emitClose: true });
		return this._openWithToken(token);
	}

	send(data: string): void {
		if (!this._native || this.readyState !== OPEN_READY_STATE) {
			throw new CloudServicesClientError(
				'socket-not-open',
				'Cannot send because the cloud-services socket is not open',
			);
		}
		this._native.send(data);
	}

	close(code = 1000, reason = 'closed'): void {
		this._manualClose = true;
		this._lifecycleId++;
		this._clearRefreshTimer();
		this._clearReconnectTimer();
		this._replaceNativeSocket({ code, reason, emitClose: true });
	}

	addEventListener(type: CloudServicesSocketEventType, listener: CloudServicesSocketListener): void {
		let listeners = this._listeners.get(type);
		if (!listeners) {
			listeners = new Set();
			this._listeners.set(type, listeners);
		}
		listeners.add(listener);
	}

	removeEventListener(type: CloudServicesSocketEventType, listener: CloudServicesSocketListener): void {
		this._listeners.get(type)?.delete(listener);
	}

	on(type: CloudServicesSocketEventType, listener: CloudServicesSocketListener): void {
		this.addEventListener(type, listener);
	}

	off(type: CloudServicesSocketEventType, listener: CloudServicesSocketListener): void {
		this.removeEventListener(type, listener);
	}

	private _openWithToken(token: CloudServicesToken): CloudServicesConnectResult {
		const url = createAuthenticatedWebSocketUrl(this._options.endpoint, {
			documentId: this._options.documentId,
			token,
			auth: this._options.auth,
		});
		const protocols = createAuthenticatedProtocols(token, this._options.auth);
		this._currentToken = { ...token };
		this._currentUrl = url;
		this._readyState = CONNECTING_READY_STATE;
		const native = this._socketFactory(url, protocols);
		this._native = native;
		this._attachNative(native);
		if (native.readyState === OPEN_READY_STATE) this._handleNativeOpen(native);
		return { token: { ...token }, url };
	}

	private _attachNative(native: CloudServicesNativeSocketLike): void {
		const handlers: NativeHandlers = {
			open: event => this._handleNativeOpen(native, event),
			message: event => this._emit('message', event),
			close: event => this._handleNativeClose(native, event),
			error: event => this._emit('error', event),
		};
		this._handlers = handlers;
		addNativeListener(native, 'open', handlers.open);
		addNativeListener(native, 'message', handlers.message);
		addNativeListener(native, 'close', handlers.close);
		addNativeListener(native, 'error', handlers.error);
	}

	private _detachNative(native: CloudServicesNativeSocketLike): void {
		if (!this._handlers) return;
		removeNativeListener(native, 'open', this._handlers.open);
		removeNativeListener(native, 'message', this._handlers.message);
		removeNativeListener(native, 'close', this._handlers.close);
		removeNativeListener(native, 'error', this._handlers.error);
		this._handlers = null;
	}

	private _handleNativeOpen(native: CloudServicesNativeSocketLike, event: unknown = {}): void {
		if (native !== this._native) return;
		this._readyState = OPEN_READY_STATE;
		this._scheduleRefresh();
		this._emit('open', event);
	}

	private _handleNativeClose(native: CloudServicesNativeSocketLike, event: unknown = {}): void {
		if (native !== this._native) return;
		this._detachNative(native);
		this._native = null;
		this._readyState = CLOSED_READY_STATE;
		this._clearRefreshTimer();
		this._emit('close', event);
		if (!this._manualClose && (this._options.autoReconnect ?? true)) this._scheduleReconnect();
	}

	private _replaceNativeSocket(options: {
		readonly code: number;
		readonly reason: string;
		readonly emitClose: boolean;
	}): void {
		const native = this._native;
		if (!native) {
			this._readyState = CLOSED_READY_STATE;
			if (options.emitClose) this._emit('close', { code: options.code, reason: options.reason });
			return;
		}
		this._detachNative(native);
		this._native = null;
		this._readyState = CLOSED_READY_STATE;
		native.close(options.code, options.reason);
		if (options.emitClose) this._emit('close', { code: options.code, reason: options.reason });
	}

	private _scheduleRefresh(): void {
		this._clearRefreshTimer();
		if (this._options.autoRefresh === false || !this._currentToken?.expiresAt) return;
		const delay = this._options.tokenManager.getRefreshDelayMs(this._currentToken);
		if (delay === null) return;
		this._refreshTimer = this._setTimeout(() => {
			void this.refreshAndReconnect('refresh').catch(error => {
				if (!this._manualClose) this._emit('error', error);
			});
		}, delay);
	}

	private _scheduleReconnect(): void {
		this._clearReconnectTimer();
		this._reconnectTimer = this._setTimeout(() => {
			this._reconnectTimer = null;
			void this.connect('reconnect').catch(error => {
				if (!this._manualClose) this._emit('error', error);
			});
		}, this._options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS);
	}

	private _clearRefreshTimer(): void {
		if (this._refreshTimer === null) return;
		this._clearTimeout(this._refreshTimer);
		this._refreshTimer = null;
	}

	private _clearReconnectTimer(): void {
		if (this._reconnectTimer === null) return;
		this._clearTimeout(this._reconnectTimer);
		this._reconnectTimer = null;
	}

	private _emit(type: CloudServicesSocketEventType, event: unknown): void {
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}

	private _assertLifecycleActive(lifecycleId: number): void {
		if (!this._manualClose && lifecycleId === this._lifecycleId) return;
		throw new CloudServicesClientError(
			'socket-closed',
			'Cloud-services socket operation was cancelled because the socket was closed',
		);
	}
}

function createDefaultSocket(url: string, protocols: readonly string[] | undefined): CloudServicesNativeSocketLike {
	if (typeof WebSocket === 'undefined') {
		throw new CloudServicesClientError(
			'websocket-unavailable',
			'No global WebSocket is available; provide socketFactory in this environment',
		);
	}
	return new WebSocket(url, protocols ? [...protocols] : undefined) as unknown as CloudServicesNativeSocketLike;
}

function addNativeListener(
	socket: CloudServicesNativeSocketLike,
	type: CloudServicesSocketEventType,
	listener: CloudServicesSocketListener,
): void {
	if (socket.addEventListener) {
		socket.addEventListener(type, listener);
		return;
	}
	socket.on?.(type, listener);
}

function removeNativeListener(
	socket: CloudServicesNativeSocketLike,
	type: CloudServicesSocketEventType,
	listener: CloudServicesSocketListener,
): void {
	if (socket.removeEventListener) {
		socket.removeEventListener(type, listener);
		return;
	}
	socket.off?.(type, listener);
}
