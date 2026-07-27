// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { model } from '@editor-clone/engine';
import {
	AWARENESS_MESSAGE_TYPE,
	AwarenessProtocol,
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	CollaborationClient,
	bindAwarenessToWebSocket,
	decodeAwarenessMessage,
	decodeCollaborationMessage,
	type CollaborationSerializedOperation,
} from '@editor-clone/collaboration-core';
import { CloudServicesClient, type CloudServicesNativeSocketLike } from '@editor-clone/cloud-services-client';
import { DocumentSession } from '@editor-clone/collaboration-server';

type Listener = (event: unknown) => void;

class SmokeSocket implements CloudServicesNativeSocketLike {
	readonly sent: string[] = [];
	readyState = 1;
	private readonly _listeners = new Map<string, Set<Listener>>();
	send(data: string): void {
		this.sent.push(data);
	}
	close(): void {
		this.readyState = 3;
	}
	addEventListener(type: 'message' | 'open' | 'close' | 'error', listener: Listener): void {
		let listeners = this._listeners.get(type);
		if (!listeners) this._listeners.set(type, (listeners = new Set()));
		listeners.add(listener);
	}
	removeEventListener(type: 'message' | 'open' | 'close' | 'error', listener: Listener): void {
		this._listeners.get(type)?.delete(listener);
	}
	emit(type: 'message' | 'open' | 'close' | 'error', event: unknown = {}): void {
		if (type === 'open') this.readyState = 1;
		if (type === 'close') this.readyState = 3;
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}
}

function noop(baseVersion: number): CollaborationSerializedOperation {
	return { __type: 'noop', schemaVersion: 1, baseVersion };
}

function insertOperation(session: DocumentSession, text: string): CollaborationSerializedOperation {
	const root = session.document.getRoot('main')!;
	return new model.operation.InsertOperation(
		0,
		model.Position.fromParentAndOffset(root, 0),
		[new model.Text(text)],
		false,
	).toJSON();
}

test.describe('P13 phase smoke — collaboration foundations', () => {
	test('P13/S02-S04/snapshot-marker-roundtrip - document snapshots preserve data markers', () => {
		const doc = new model.Document();
		const root = doc.createRoot('$root', 'main');
		doc.change(writer => {
			const paragraph = writer.insertElement('paragraph', root);
			writer.insertText('Snapshot', {}, paragraph, 0);
			writer.addMarker('comment:smoke', {
				range: writer.createRangeIn(paragraph),
				affectsData: true,
				usingOperation: true,
			});
		});
		const restored = model.Document.fromSnapshot(doc.toSnapshot());
		expect(restored.markers.get('comment:smoke')?.affectsData).toBe(true);
		expect(restored.version).toBe(doc.version);
	});

	test('P13/S05/awareness-websocket-bridge - awareness sync/remove messages flow through a socket', () => {
		const socket = new SmokeSocket();
		const awareness = new AwarenessProtocol({ clientId: 'alice', user: { id: 'alice', name: 'Alice' } });
		const bridge = bindAwarenessToWebSocket(awareness, socket);
		expect(decodeAwarenessMessage(socket.sent[0]!)).toMatchObject({ type: AWARENESS_MESSAGE_TYPE, kind: 'sync' });
		bridge.destroy();
		expect(decodeAwarenessMessage(socket.sent.at(-1)!)).toMatchObject({ kind: 'remove', senderId: 'alice' });
	});

	test('P13/S06/collaboration-client-queue - client sends hello/catchup and clears acknowledged operations', () => {
		const socket = new SmokeSocket();
		const client = new CollaborationClient({ documentId: 'doc', clientId: 'alice', sessionId: 's1', socket });
		client.connect();
		socket.emit('open');
		client.submitOperation(noop(0), { requestId: 'op-1' });
		expect(decodeCollaborationMessage(socket.sent[0]!)).toMatchObject({ kind: 'hello' });
		expect(client.pending).toHaveLength(1);
		socket.emit('message', {
			data: JSON.stringify({
				type: COLLABORATION_MESSAGE_TYPE,
				schemaVersion: COLLABORATION_PROTOCOL_VERSION,
				kind: 'ack',
				documentId: 'doc',
				clientId: 'alice',
				sentAt: 1,
				requestId: 'op-1',
				baseVersion: 0,
				serverVersion: 1,
				operation: noop(0),
			}),
		});
		expect(client.pending).toHaveLength(0);
	});

	test('P13/S07/collaboration-server-session - session accepts operations and returns catchup', () => {
		const session = new DocumentSession({ documentId: 'doc' });
		const accepted = session.handleClientMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'operation',
			documentId: 'doc',
			clientId: 'alice',
			sentAt: 1,
			requestId: 'a1',
			baseVersion: 0,
			operation: insertOperation(session, 'A'),
		});
		const catchup = session.handleClientMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'catchup',
			documentId: 'doc',
			clientId: 'bob',
			sentAt: 2,
			sinceVersion: 0,
		});
		expect(accepted.responses[0]).toMatchObject({ kind: 'ack', serverVersion: 1 });
		expect(catchup.responses[0]).toMatchObject({ kind: 'catchup', serverVersion: 1 });
	});

	test('P13/S08/cloud-services-client - cloud client multiplexes awareness and collaboration channels', async () => {
		const sockets: SmokeSocket[] = [];
		const client = new CloudServicesClient({
			documentId: 'doc',
			endpoint: 'wss://example.test/doc',
			clientId: 'alice',
			user: { id: 'alice', name: 'Alice' },
			tokenProvider: () => ({ value: 'token' }),
			socketFactory: () => {
				const socket = new SmokeSocket();
				sockets.push(socket);
				return socket;
			},
			collaboration: { sessionId: 's1' },
		});
		await client.connect();
		sockets[0]!.emit('open');
		expect(sockets[0]!.sent.map(item => JSON.parse(item).type)).toContain(AWARENESS_MESSAGE_TYPE);
		expect(sockets[0]!.sent.map(item => JSON.parse(item).type)).toContain(COLLABORATION_MESSAGE_TYPE);
	});
});
