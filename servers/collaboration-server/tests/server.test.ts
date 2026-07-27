// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	decodeCollaborationMessage,
	encodeCollaborationMessage,
	type CollaborationClientMessage,
} from '@editor-clone/collaboration-core';
import { CollaborationServerController, createCollaborationFastifyServer } from '../src/index.js';

class FakeSocket {
	readonly sent: string[] = [];
	readyState = 1;
	private readonly _listeners = new Map<string, Set<(...args: unknown[]) => void>>();

	send(data: string): void {
		this.sent.push(data);
	}

	on(event: 'message' | 'close' | 'error', listener: (...args: unknown[]) => void): void {
		let listeners = this._listeners.get(event);
		if (!listeners) {
			listeners = new Set();
			this._listeners.set(event, listeners);
		}
		listeners.add(listener);
	}

	emit(event: 'message' | 'close' | 'error', data: unknown = {}): void {
		for (const listener of this._listeners.get(event) ?? []) listener(data);
	}
}

function hello(lastKnownVersion = 0): CollaborationClientMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'hello',
		documentId: 'doc-1',
		clientId: 'alice',
		sentAt: 1_000,
		sessionId: 'session-1',
		lastKnownVersion,
		pending: [],
	};
}

describe('CollaborationServerController', () => {
	it('binds sockets, ignores awareness envelopes, and removes peers on disconnect', async () => {
		const controller = new CollaborationServerController({ now: () => 10 });
		const socket = new FakeSocket();
		await controller.acceptSocket('doc-1', socket);
		socket.emit('message', JSON.stringify({ type: 'editor-clone:awareness', kind: 'sync' }));
		expect(socket.sent).toHaveLength(0);

		socket.emit('message', encodeCollaborationMessage(hello()));
		expect(socket.sent.map(item => decodeCollaborationMessage(item))).toMatchObject([
			{ kind: 'ready', serverVersion: 0 },
			{ kind: 'catchup', baseVersion: 0, serverVersion: 0 },
		]);
		const session = await controller.getSession('doc-1');
		expect(session.connectionCount).toBe(1);

		socket.emit('close');
		expect(session.connectionCount).toBe(0);
		await controller.close();
	});
});

describe('createCollaborationFastifyServer', () => {
	it('exposes a health route backed by the session controller', async () => {
		const { app, controller } = await createCollaborationFastifyServer();
		await controller.getSession('doc-1');
		const response = await app.inject({ method: 'GET', url: '/healthz' });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toEqual({ ok: true, documents: ['doc-1'] });
		await app.close();
	});
});
