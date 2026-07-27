// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	AWARENESS_MESSAGE_TYPE,
	AWARENESS_PROTOCOL_VERSION,
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	decodeAwarenessMessage,
	encodeAwarenessMessage,
	encodeCollaborationMessage,
	type AwarenessUpdateMessage,
	type CollaborationReadyMessage,
} from '@editor-clone/collaboration-core';
import { CloudServicesClient, type CloudServicesNativeSocketLike } from '../src/index.js';

class FakeNativeSocket implements CloudServicesNativeSocketLike {
	readonly sent: string[] = [];
	readonly closes: Array<{ code?: number; reason?: string }> = [];
	readyState = 0;
	private readonly _listeners = new Map<string, Set<(event: unknown) => void>>();

	send(data: string): void {
		this.sent.push(data);
	}

	close(code?: number, reason?: string): void {
		this.closes.push({ code, reason });
		this.readyState = 3;
	}

	addEventListener(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void {
		let listeners = this._listeners.get(type);
		if (!listeners) {
			listeners = new Set();
			this._listeners.set(type, listeners);
		}
		listeners.add(listener);
	}

	removeEventListener(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void {
		this._listeners.get(type)?.delete(listener);
	}

	emit(type: 'message' | 'open' | 'close' | 'error', event: unknown = {}): void {
		if (type === 'open') this.readyState = 1;
		if (type === 'close') this.readyState = 3;
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}
}

function ready(): CollaborationReadyMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'ready',
		documentId: 'doc-1',
		clientId: 'server',
		sentAt: 2_000,
		serverVersion: 0,
	};
}

function awarenessUpdate(): AwarenessUpdateMessage {
	return {
		type: AWARENESS_MESSAGE_TYPE,
		schemaVersion: AWARENESS_PROTOCOL_VERSION,
		kind: 'update',
		senderId: 'bob',
		sentAt: 3_000,
		state: {
			clientId: 'bob',
			user: { id: 'bob', name: 'Bob' },
			status: 'online',
			cursor: null,
			selection: null,
			updatedAt: 3_000,
		},
	};
}

describe('CloudServicesClient', () => {
	it('multiplexes collaboration and awareness over one authenticated socket', async () => {
		const sockets: FakeNativeSocket[] = [];
		const urls: string[] = [];
		const client = new CloudServicesClient({
			documentId: 'doc-1',
			endpoint: 'wss://example.test/collaboration/doc-1',
			clientId: 'alice',
			user: { id: 'alice', name: 'Alice' },
			tokenProvider: () => ({ value: 'jwt-1' }),
			socketFactory: url => {
				urls.push(url);
				const socket = new FakeNativeSocket();
				sockets.push(socket);
				return socket;
			},
			collaboration: { sessionId: 'session-1', idFactory: () => 'request-1' },
		});

		await client.connect();
		expect(urls).toEqual(['wss://example.test/collaboration/doc-1?token=jwt-1']);
		sockets[0]!.emit('open');

		const outbound = sockets[0]!.sent.map(item => JSON.parse(item) as { type: string; kind: string });
		expect(outbound).toEqual([
			{
				type: AWARENESS_MESSAGE_TYPE,
				schemaVersion: 1,
				kind: 'sync',
				senderId: 'alice',
				sentAt: expect.any(Number),
				states: expect.any(Array),
			},
			{
				type: COLLABORATION_MESSAGE_TYPE,
				schemaVersion: 1,
				kind: 'hello',
				documentId: 'doc-1',
				clientId: 'alice',
				sentAt: expect.any(Number),
				sessionId: 'session-1',
				lastKnownVersion: 0,
				pending: [],
			},
			{
				type: COLLABORATION_MESSAGE_TYPE,
				schemaVersion: 1,
				kind: 'catchup',
				documentId: 'doc-1',
				clientId: 'alice',
				sentAt: expect.any(Number),
				sinceVersion: 0,
			},
		]);

		sockets[0]!.emit('message', { data: encodeAwarenessMessage(awarenessUpdate()) });
		expect(client.awareness.getRemoteState('bob')?.user.name).toBe('Bob');

		sockets[0]!.emit('message', { data: encodeCollaborationMessage(ready()) });
		expect(client.collaboration.baseVersion).toBe(0);

		client.disconnect();
		expect(decodeAwarenessMessage(sockets[0]!.sent.at(-1)!)).toMatchObject({ kind: 'remove', senderId: 'alice' });
		expect(sockets[0]!.closes).toEqual([{ code: 1000, reason: 'closed' }]);
	});

	it('refreshes the JWT by reconnecting the same multiplexed protocols', async () => {
		let sequence = 0;
		const sockets: FakeNativeSocket[] = [];
		const client = new CloudServicesClient({
			documentId: 'doc-1',
			endpoint: 'wss://example.test/collaboration/doc-1',
			clientId: 'alice',
			user: { id: 'alice' },
			tokenProvider: () => ({ value: `jwt-${++sequence}` }),
			socketFactory: () => {
				const socket = new FakeNativeSocket();
				sockets.push(socket);
				return socket;
			},
			collaboration: { sessionId: 'session-1' },
		});

		await client.connect();
		sockets[0]!.emit('open');
		await client.refreshToken();
		expect(sockets).toHaveLength(2);
		expect(sockets[0]!.closes).toEqual([{ code: 4001, reason: 'auth-refresh' }]);
		sockets[1]!.emit('open');
		expect(sockets[1]!.sent.map(item => JSON.parse(item).type)).toEqual([
			AWARENESS_MESSAGE_TYPE,
			COLLABORATION_MESSAGE_TYPE,
			COLLABORATION_MESSAGE_TYPE,
		]);
	});

	it('row 15062 / reference-editor#17462: does not reconnect from a pending token refresh after destroy', async () => {
		let now = 0;
		let refreshResolve: ((token: { value: string; expiresAt: number }) => void) | null = null;
		const sockets: FakeNativeSocket[] = [];
		const timers: Array<{ readonly handler: () => void; cleared: boolean }> = [];
		const errors: unknown[] = [];
		const client = new CloudServicesClient({
			documentId: 'doc-1',
			endpoint: 'wss://example.test/collaboration/doc-1',
			clientId: 'alice',
			user: { id: 'alice' },
			tokenRefreshMarginMs: 10,
			now: () => now,
			tokenProvider: request => {
				if (request.reason === 'connect') return { value: 'jwt-1', expiresAt: 20 };
				return new Promise(resolve => {
					refreshResolve = resolve;
				});
			},
			socketFactory: () => {
				const socket = new FakeNativeSocket();
				sockets.push(socket);
				return socket;
			},
			setTimeout: handler => {
				const timer = { handler, cleared: false };
				timers.push(timer);
				return timer;
			},
			clearTimeout: handle => {
				(handle as { cleared: boolean }).cleared = true;
			},
			collaboration: { sessionId: 'session-1' },
		});
		client.socket.addEventListener('error', error => errors.push(error));

		await client.connect();
		sockets[0]!.emit('open');
		expect(timers).toHaveLength(1);

		now = 10;
		timers[0]!.handler();
		expect(refreshResolve).not.toBeNull();
		client.destroy();
		refreshResolve!({ value: 'jwt-2', expiresAt: 40 });
		await Promise.resolve();
		await Promise.resolve();
		await new Promise<void>(resolve => setTimeout(resolve, 0));

		expect(sockets).toHaveLength(1);
		expect(sockets[0]!.closes).toContainEqual({ code: 1000, reason: 'destroyed' });
		expect(errors).toEqual([]);
	});
});
