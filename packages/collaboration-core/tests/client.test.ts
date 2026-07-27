// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { EmitterEventInfo } from '@editor-clone/utils';

import {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	CollaborationClient,
	CollaborationProtocolError,
	decodeCollaborationMessage,
	transformSerializedOperation,
	type CollaborationAcceptedOperation,
	type CollaborationMessage,
	type CollaborationQueuedOperation,
	type CollaborationSerializedOperation,
} from '../src/index.js';
import { model } from '@editor-clone/engine';

const noop = (baseVersion: number): CollaborationSerializedOperation => ({
	__type: 'noop',
	schemaVersion: 1,
	baseVersion,
});

class FakeSocket {
	readonly sent: string[] = [];
	readyState = 0;
	closed = false;
	private readonly _listeners = new Map<string, Set<(event: unknown) => void>>();

	send(data: string): void {
		this.sent.push(data);
	}

	close(): void {
		this.closed = true;
		this.readyState = 3;
		this.emit('close');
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

function createClient(
	socket: FakeSocket,
	extra: Partial<ConstructorParameters<typeof CollaborationClient>[0]> = {},
): CollaborationClient {
	return new CollaborationClient({
		documentId: 'doc-1',
		clientId: 'alice',
		sessionId: 'session-1',
		socket,
		now: () => 1_000,
		idFactory: () => 'generated-id',
		...extra,
	});
}

function serverAck(requestId: string, serverVersion: number, operation = noop(0)): CollaborationMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'ack',
		documentId: 'doc-1',
		clientId: 'alice',
		sentAt: 2_000,
		requestId,
		baseVersion: operation.baseVersion,
		serverVersion,
		operation,
	};
}

function remoteOperation(clientId: string, serverVersion: number, operation = noop(0)): CollaborationMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'operation',
		documentId: 'doc-1',
		clientId,
		sentAt: 2_000,
		requestId: `${clientId}-${serverVersion}`,
		baseVersion: operation.baseVersion,
		serverVersion,
		operation,
	};
}

describe('CollaborationClient', () => {
	it('announces hello and catch-up over a reconnecting-capable socket', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, { baseVersion: 3 });
		const states: string[] = [];
		client.on('change:connectionState', (_info, state) => states.push(state as string));

		client.connect();
		expect(client.connectionState).toBe('connecting');
		socket.emit('open');

		expect(states).toEqual(['connecting', 'connected']);
		expect(socket.sent).toHaveLength(2);
		expect(decodeCollaborationMessage(socket.sent[0]!)).toMatchObject({
			kind: 'hello',
			documentId: 'doc-1',
			clientId: 'alice',
			sessionId: 'session-1',
			lastKnownVersion: 3,
		});
		expect(decodeCollaborationMessage(socket.sent[1]!)).toMatchObject({ kind: 'catchup', sinceVersion: 3 });
	});

	it('queues local operations, sends them, and transforms remaining pending operations on ack', () => {
		const socket = new FakeSocket();
		const transforms: Array<{ pending: string; accepted: string }> = [];
		const client = createClient(socket, {
			transformOperations: (pending: CollaborationQueuedOperation, accepted: CollaborationAcceptedOperation) => {
				transforms.push({ pending: pending.requestId, accepted: accepted.requestId });
				return [{ ...pending.operation, baseVersion: accepted.serverVersion }];
			},
		});
		client.connect();
		socket.emit('open');

		client.submitOperation(noop(0), { requestId: 'op-1' });
		client.submitOperation(noop(0), { requestId: 'op-2' });
		expect(client.pending.map(item => item.requestId)).toEqual(['op-1', 'op-2']);
		expect(decodeCollaborationMessage(socket.sent.at(-1)!)).toMatchObject({ kind: 'operation', requestId: 'op-2' });

		client.receiveMessage(serverAck('op-1', 7, noop(0)));

		expect(client.baseVersion).toBe(7);
		expect(client.pending).toHaveLength(1);
		expect(client.pending[0]!.requestId).toBe('op-2');
		expect(client.pending[0]!.operation.baseVersion).toBe(7);
		expect(transforms).toEqual([{ pending: 'op-2', accepted: 'op-1' }]);
	});

	it('transforms pending operations against remote operations and emits operation events', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, {
			transformOperations: (pending: CollaborationQueuedOperation, accepted: CollaborationAcceptedOperation) => [
				{ ...pending.operation, baseVersion: accepted.serverVersion },
			],
		});
		const operations: CollaborationAcceptedOperation[] = [];
		client.on('operation', (_info: EmitterEventInfo, event) =>
			operations.push((event as { accepted: CollaborationAcceptedOperation }).accepted),
		);
		client.submitOperation(noop(0), { requestId: 'local-1', broadcast: false });

		client.receiveMessage(remoteOperation('bob', 4, noop(0)));

		expect(client.baseVersion).toBe(4);
		expect(client.pending[0]!.operation.baseVersion).toBe(4);
		expect(operations).toHaveLength(1);
		expect(operations[0]!.clientId).toBe('bob');
	});

	it('resends state catch-up information after reconnect opens', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, { baseVersion: 5 });
		client.submitOperation(noop(5), { requestId: 'pending-1', broadcast: false });
		client.connect();
		socket.emit('open');
		socket.sent.length = 0;

		socket.emit('close');
		expect(client.connectionState).toBe('reconnecting');
		socket.emit('open');

		const hello = decodeCollaborationMessage(socket.sent[0]!);
		expect(hello).toMatchObject({ kind: 'hello', lastKnownVersion: 5 });
		expect((hello as unknown as { pending: unknown[] }).pending).toHaveLength(1);
		expect(decodeCollaborationMessage(socket.sent[1]!)).toMatchObject({ kind: 'catchup', sinceVersion: 5 });
	});

	it('applies catch-up batches in order and ignores non-collaboration envelopes', () => {
		const socket = new FakeSocket();
		const seen: string[] = [];
		const client = createClient(socket, {
			transformOperations: pending => [{ ...pending.operation, baseVersion: pending.operation.baseVersion + 1 }],
		});
		client.on('operation', (_info, event) =>
			seen.push((event as { accepted: CollaborationAcceptedOperation }).accepted.clientId),
		);
		client.submitOperation(noop(0), { requestId: 'local-1', broadcast: false });
		client.connect();

		socket.emit('message', { data: JSON.stringify({ type: 'editor-clone:awareness', kind: 'sync' }) });
		socket.emit('message', {
			data: JSON.stringify({
				type: COLLABORATION_MESSAGE_TYPE,
				schemaVersion: COLLABORATION_PROTOCOL_VERSION,
				kind: 'catchup',
				documentId: 'doc-1',
				clientId: 'server',
				sentAt: 3_000,
				baseVersion: 0,
				serverVersion: 2,
				operations: [
					{ requestId: 'remote-1', clientId: 'bob', baseVersion: 0, serverVersion: 1, operation: noop(0) },
					{ requestId: 'remote-2', clientId: 'carol', baseVersion: 1, serverVersion: 2, operation: noop(1) },
				],
			}),
		});

		expect(client.baseVersion).toBe(2);
		expect(client.pending[0]!.operation.baseVersion).toBe(2);
		expect(seen).toEqual(['bob', 'carol']);
	});

	it('rejects malformed collaboration payloads before mutating queue state', () => {
		const socket = new FakeSocket();
		const client = createClient(socket);
		client.submitOperation(noop(0), { requestId: 'local-1', broadcast: false });

		expect(() =>
			client.receiveMessage({
				type: COLLABORATION_MESSAGE_TYPE,
				schemaVersion: 999,
				kind: 'ack',
				documentId: 'doc-1',
				clientId: 'alice',
				sentAt: 1,
				requestId: 'local-1',
				baseVersion: 0,
				serverVersion: 1,
			}),
		).toThrow(CollaborationProtocolError);
		expect(client.pending.map(item => item.requestId)).toEqual(['local-1']);
	});

	it('can transform serialized operations with the engine OT matrix', () => {
		const doc = new model.Document();
		const root = doc.createRoot('$root', 'main');
		const local = new model.operation.InsertOperation(
			0,
			model.Position.fromParentAndOffset(root, 0),
			[new model.Text('L')],
			false,
		).toJSON();
		const remote = new model.operation.InsertOperation(
			0,
			model.Position.fromParentAndOffset(root, 0),
			[new model.Text('R')],
			false,
		).toJSON();

		const [transformed] = transformSerializedOperation(local, remote, {
			document: doc,
			localClientId: 'alice',
			acceptedClientId: 'bob',
		}) as [Extract<CollaborationSerializedOperation, { __type: 'insert' }>];

		expect(transformed.position.path).toEqual([1]);
	});
});
