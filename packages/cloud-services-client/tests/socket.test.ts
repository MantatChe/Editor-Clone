// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { JwtTokenManager, CloudServicesMultiplexSocket, type CloudServicesNativeSocketLike } from '../src/index.js';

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

describe('CloudServicesMultiplexSocket', () => {
	it('reuses an in-flight connection instead of opening duplicate sockets', async () => {
		let tokenRequests = 0;
		const sockets: FakeNativeSocket[] = [];
		const manager = new JwtTokenManager({
			provider: () => ({ value: `token-${++tokenRequests}` }),
		});
		const socket = new CloudServicesMultiplexSocket({
			documentId: 'doc-1',
			endpoint: 'wss://example.test/collaboration/doc-1',
			tokenManager: manager,
			socketFactory: () => {
				const fake = new FakeNativeSocket();
				sockets.push(fake);
				return fake;
			},
			autoRefresh: false,
		});

		const first = await socket.connect('connect');
		const second = await socket.connect('reconnect');

		expect(first).toEqual(second);
		expect(tokenRequests).toBe(1);
		expect(sockets).toHaveLength(1);
	});

	it('opens with token auth, relays messages, and reconnects with a refreshed token', async () => {
		let now = 1_000;
		let tokenSequence = 0;
		const sockets: FakeNativeSocket[] = [];
		const urls: string[] = [];
		const manager = new JwtTokenManager({
			provider: () => ({ value: `token-${++tokenSequence}`, expiresAt: now + 10_000 }),
			refreshMarginMs: 1_000,
			now: () => now,
		});
		const socket = new CloudServicesMultiplexSocket({
			documentId: 'doc-1',
			endpoint: ({ documentId }) => `wss://example.test/collaboration/${documentId}`,
			tokenManager: manager,
			socketFactory: url => {
				urls.push(url);
				const fake = new FakeNativeSocket();
				sockets.push(fake);
				return fake;
			},
			autoRefresh: false,
		});
		const events: string[] = [];
		socket.addEventListener('open', () => events.push('open'));
		socket.addEventListener('close', () => events.push('close'));
		socket.addEventListener('message', event => events.push(String((event as { data: string }).data)));

		await socket.connect('connect');
		expect(urls[0]).toBe('wss://example.test/collaboration/doc-1?token=token-1');
		sockets[0]!.emit('open');
		socket.send('hello');
		sockets[0]!.emit('message', { data: 'server-message' });
		expect(sockets[0]!.sent).toEqual(['hello']);
		expect(events).toEqual(['open', 'server-message']);

		now += 9_500;
		await socket.refreshAndReconnect('manual');
		expect(sockets[0]!.closes).toEqual([{ code: 4001, reason: 'auth-refresh' }]);
		expect(urls[1]).toBe('wss://example.test/collaboration/doc-1?token=token-2');
		expect(events).toEqual(['open', 'server-message', 'close']);
	});
});
