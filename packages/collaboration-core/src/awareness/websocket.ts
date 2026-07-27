// SPDX-License-Identifier: MIT

import type { EmitterEventInfo } from '@editor-clone/utils';
import type { AwarenessProtocol } from './protocol.js';
import { AWARENESS_MESSAGE_TYPE } from './types.js';
import type { AwarenessMessage, AwarenessOutgoingEvent } from './types.js';
import { encodeAwarenessMessage } from './validation.js';

export interface AwarenessWebSocketLike {
	readonly readyState?: number;
	send(data: string): void;
	addEventListener?(type: 'message' | 'open' | 'close', listener: (event: unknown) => void): void;
	removeEventListener?(type: 'message' | 'open' | 'close', listener: (event: unknown) => void): void;
	on?(type: 'message' | 'open' | 'close', listener: (event: unknown) => void): void;
	off?(type: 'message' | 'open' | 'close', listener: (event: unknown) => void): void;
}

export interface AwarenessWebSocketBridgeOptions {
	readonly announceOnBind?: boolean;
	readonly announceOnOpen?: boolean;
	readonly sendRemoveOnDestroy?: boolean;
}

const OPEN_READY_STATE = 1;
const SKIP_NON_AWARENESS_PAYLOAD = Symbol('skipNonAwarenessPayload');

export class AwarenessWebSocketBridge {
	private readonly _announceOnOpen: boolean;
	private readonly _sendRemoveOnDestroy: boolean;
	private _destroyed = false;
	private readonly _handleOutgoing = (_info: EmitterEventInfo, event?: unknown): void => {
		const outgoing = event as AwarenessOutgoingEvent | undefined;
		if (outgoing?.message) this.send(outgoing.message);
	};
	private readonly _handleMessage = (event: unknown): void => {
		if (this._destroyed) return;
		const payload = extractAwarenessPayload(extractMessageData(event));
		if (payload === SKIP_NON_AWARENESS_PAYLOAD) return;
		this.protocol.receiveMessage(payload);
	};
	private readonly _handleOpen = (): void => {
		if (!this._announceOnOpen || this._destroyed) return;
		this.send(this.protocol.createSyncMessage());
	};

	constructor(
		readonly protocol: AwarenessProtocol,
		readonly socket: AwarenessWebSocketLike,
		options: AwarenessWebSocketBridgeOptions = {},
	) {
		this._announceOnOpen = options.announceOnOpen ?? true;
		this._sendRemoveOnDestroy = options.sendRemoveOnDestroy ?? true;
		protocol.on('outgoing', this._handleOutgoing as (info: EmitterEventInfo, ...args: unknown[]) => void);
		addSocketListener(socket, 'message', this._handleMessage);
		addSocketListener(socket, 'open', this._handleOpen);
		if (options.announceOnBind ?? true) this.send(protocol.createSyncMessage());
	}

	send(message: AwarenessMessage): boolean {
		if (this._destroyed) return false;
		if (this.socket.readyState !== undefined && this.socket.readyState !== OPEN_READY_STATE) return false;
		this.socket.send(encodeAwarenessMessage(message));
		return true;
	}

	destroy(): void {
		if (this._destroyed) return;
		if (this._sendRemoveOnDestroy) this.send(this.protocol.createRemoveMessage());
		this._destroyed = true;
		this.protocol.off('outgoing', this._handleOutgoing as (info: EmitterEventInfo, ...args: unknown[]) => void);
		removeSocketListener(this.socket, 'message', this._handleMessage);
		removeSocketListener(this.socket, 'open', this._handleOpen);
	}
}

export function bindAwarenessToWebSocket(
	protocol: AwarenessProtocol,
	socket: AwarenessWebSocketLike,
	options?: AwarenessWebSocketBridgeOptions,
): AwarenessWebSocketBridge {
	return new AwarenessWebSocketBridge(protocol, socket, options);
}

function addSocketListener(
	socket: AwarenessWebSocketLike,
	type: 'message' | 'open' | 'close',
	listener: (event: unknown) => void,
): void {
	if (socket.addEventListener) {
		socket.addEventListener(type, listener);
		return;
	}
	socket.on?.(type, listener);
}

function removeSocketListener(
	socket: AwarenessWebSocketLike,
	type: 'message' | 'open' | 'close',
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

function extractAwarenessPayload(input: unknown): unknown | typeof SKIP_NON_AWARENESS_PAYLOAD {
	if (typeof input === 'string') {
		try {
			return filterParsedPayload(JSON.parse(input) as unknown);
		} catch {
			return input;
		}
	}
	return filterParsedPayload(input);
}

function filterParsedPayload(input: unknown): unknown | typeof SKIP_NON_AWARENESS_PAYLOAD {
	if (typeof input === 'object' && input !== null && 'type' in input) {
		const type = (input as { readonly type: unknown }).type;
		if (type !== AWARENESS_MESSAGE_TYPE) return SKIP_NON_AWARENESS_PAYLOAD;
	}
	return input;
}
