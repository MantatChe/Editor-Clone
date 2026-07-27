// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { model } from '@editor-clone/engine';
import {
	AWARENESS_MESSAGE_TYPE,
	AWARENESS_PROTOCOL_VERSION,
	AwarenessProtocol,
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	CollaborationClient,
	bindAwarenessToWebSocket,
	decodeAwarenessMessage,
	decodeCollaborationMessage,
	type AwarenessMessage,
	type CollaborationAcceptedOperation,
	type CollaborationClientMessage,
	type CollaborationMessage,
	type CollaborationQueuedOperation,
	type CollaborationSerializedOperation,
} from '@editor-clone/collaboration-core';
import { CloudServicesClient, type CloudServicesNativeSocketLike } from '@editor-clone/cloud-services-client';
import { DocumentSession } from '@editor-clone/collaboration-server';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

const P13_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P13_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);

interface P13FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: () => Promise<void> | void;
}

type Listener = (event: unknown) => void;

class FakeSocket implements CloudServicesNativeSocketLike {
	readonly sent: string[] = [];
	readonly closes: Array<{ readonly code?: number; readonly reason?: string }> = [];
	readyState = 0;
	private readonly _listeners = new Map<string, Set<Listener>>();

	send(data: string): void {
		this.sent.push(data);
	}

	close(code?: number, reason?: string): void {
		this.closes.push({ code, reason });
		this.readyState = 3;
		this.emit('close');
	}

	addEventListener(type: 'message' | 'open' | 'close' | 'error', listener: Listener): void {
		let listeners = this._listeners.get(type);
		if (!listeners) {
			listeners = new Set();
			this._listeners.set(type, listeners);
		}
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

function collaborationAck(requestId: string, serverVersion: number): CollaborationMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'ack',
		documentId: 'doc-1',
		clientId: 'alice',
		sentAt: 2_000,
		requestId,
		baseVersion: serverVersion - 1,
		serverVersion,
		operation: noop(serverVersion - 1),
	};
}

function createAwareness(clientId: string, now = () => 1_000): AwarenessProtocol {
	return new AwarenessProtocol({
		clientId,
		user: { id: clientId, name: clientId.toUpperCase() },
		now,
	});
}

function insertTextOperation(
	session: DocumentSession,
	text: string,
	baseVersion: number,
	offset = 0,
): CollaborationSerializedOperation {
	const root = session.document.getRoot('main');
	if (!root) throw new Error('Missing collaboration session root');
	return new model.operation.InsertOperation(
		baseVersion,
		model.Position.fromParentAndOffset(root, offset),
		[new model.Text(text)],
		false,
	).toJSON();
}

function collaborationOperationMessage(
	session: DocumentSession,
	clientId: string,
	requestId: string,
	operation: CollaborationSerializedOperation,
): CollaborationClientMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'operation' as const,
		documentId: session.documentId,
		clientId,
		sentAt: 1_000,
		requestId,
		baseVersion: operation.baseVersion,
		operation,
	};
}

function sessionRootText(session: DocumentSession): string {
	const root = session.document.getRoot('main');
	if (!root) throw new Error('Missing collaboration session root');
	return [...root.getChildren()].map(child => (child instanceof model.Text ? child.data : '')).join('');
}

function createSnapshotDocument(): model.Document {
	const doc = new model.Document();
	const root = doc.createRoot('$root', 'main');
	doc.change(writer => {
		const paragraph = writer.insertElement('paragraph', root);
		writer.insertText('Snapshot', { bold: true }, paragraph, paragraph.maxOffset);
		writer.addMarker('comment:e2e', {
			range: writer.createRangeIn(paragraph),
			usingOperation: true,
			affectsData: true,
		});
	});
	return doc;
}

export const P13_FEATURE_MATRIX: readonly P13FeatureProbe[] = [
	{
		id: 'snapshot-roundtrip-marker',
		phase: 'P13',
		slice: 'S02-S04',
		title: 'document snapshots preserve operation-managed data markers',
		run: () => {
			const doc = createSnapshotDocument();
			const restored = model.Document.fromSnapshot(JSON.parse(JSON.stringify(doc.toSnapshot())));
			const restoredRoot = restored.getRoot('main')!;
			const paragraph = restoredRoot.getChild(0) as model.Element;
			const text = paragraph.getChild(0) as model.Text;
			const marker = restored.markers.get('comment:e2e');

			expect(restored.version).toBe(doc.version);
			expect(text.data).toBe('Snapshot');
			expect(text.getAttribute('bold')).toBe(true);
			expect(marker?.affectsData).toBe(true);
			expect(marker?.managedUsingOperations).toBe(true);
		},
	},
	{
		id: 'awareness-shared-socket',
		phase: 'P13',
		slice: 'S05',
		title: 'awareness publishes and receives cursor state over a shared socket',
		run: () => {
			const alice = createAwareness('alice', () => 10);
			const bob = createAwareness('bob', () => 20);
			const socket = new FakeSocket();
			socket.readyState = 1;
			const bridge = bindAwarenessToWebSocket(bob, socket);

			expect(decodeAwarenessMessage(socket.sent[0]!) as AwarenessMessage).toMatchObject({
				type: AWARENESS_MESSAGE_TYPE,
				schemaVersion: AWARENESS_PROTOCOL_VERSION,
				kind: 'sync',
				senderId: 'bob',
			});

			alice.updateLocal(
				{
					cursor: { rootName: 'main', path: [0, 3] },
					selection: {
						ranges: [
							{
								start: { rootName: 'main', path: [0, 1] },
								end: { rootName: 'main', path: [0, 5] },
							},
						],
						isBackward: false,
					},
				},
				{ broadcast: false },
			);
			socket.emit('message', { data: JSON.stringify(alice.createUpdateMessage()) });
			expect(bob.getRemoteState('alice')?.cursor).toEqual({ rootName: 'main', path: [0, 3] });

			bridge.destroy();
			expect(decodeAwarenessMessage(socket.sent.at(-1)!)).toMatchObject({ kind: 'remove', senderId: 'bob' });
		},
	},
	{
		id: 'collaboration-client-queue',
		phase: 'P13',
		slice: 'S06',
		title: 'collaboration client announces, queues, acks, and ignores awareness envelopes',
		run: () => {
			const socket = new FakeSocket();
			const client = new CollaborationClient({
				documentId: 'doc-1',
				clientId: 'alice',
				sessionId: 'session-1',
				socket,
				now: () => 1_000,
				idFactory: () => 'generated-id',
				transformOperations: (
					pending: CollaborationQueuedOperation,
					accepted: CollaborationAcceptedOperation,
				) => [{ ...pending.operation, baseVersion: accepted.serverVersion }],
			});

			client.connect();
			socket.emit('open');
			expect(decodeCollaborationMessage(socket.sent[0]!)).toMatchObject({
				kind: 'hello',
				lastKnownVersion: 0,
			});
			expect(decodeCollaborationMessage(socket.sent[1]!)).toMatchObject({ kind: 'catchup', sinceVersion: 0 });

			client.submitOperation(noop(0), { requestId: 'local-1' });
			expect(client.pending.map(item => item.requestId)).toEqual(['local-1']);
			socket.emit('message', { data: JSON.stringify({ type: AWARENESS_MESSAGE_TYPE, kind: 'sync' }) });
			socket.emit('message', { data: JSON.stringify(collaborationAck('local-1', 1)) });
			expect(client.pending).toHaveLength(0);
			expect(client.baseVersion).toBe(1);
		},
	},
	{
		id: 'collaboration-server-catchup',
		phase: 'P13',
		slice: 'S07',
		title: 'collaboration server accepts operations and returns catch-up batches',
		run: () => {
			const session = new DocumentSession({ documentId: 'doc-1', now: () => 5_000 });
			const first = session.handleClientMessage(
				collaborationOperationMessage(session, 'alice', 'a-1', insertTextOperation(session, 'A', 0)),
			);
			const second = session.handleClientMessage(
				collaborationOperationMessage(session, 'bob', 'b-1', insertTextOperation(session, 'B', 0)),
			);
			const catchup = session.handleClientMessage({
				type: COLLABORATION_MESSAGE_TYPE,
				schemaVersion: COLLABORATION_PROTOCOL_VERSION,
				kind: 'catchup',
				documentId: 'doc-1',
				clientId: 'carol',
				sentAt: 6_000,
				sinceVersion: 0,
			});

			expect(first.responses).toMatchObject([{ kind: 'ack', requestId: 'a-1', serverVersion: 1 }]);
			expect(second.responses).toMatchObject([{ kind: 'ack', requestId: 'b-1', serverVersion: 2 }]);
			expect(session.version).toBe(2);
			expect(sessionRootText(session)).toBe('BA');
			expect(catchup.responses[0]).toMatchObject({ kind: 'catchup', baseVersion: 0, serverVersion: 2 });
			expect((catchup.responses[0] as { operations: readonly unknown[] }).operations).toHaveLength(2);
		},
	},
	{
		id: 'cloud-services-multiplex',
		phase: 'P13',
		slice: 'S08',
		title: 'cloud services client multiplexes auth, awareness, and collaboration',
		run: async () => {
			const sockets: FakeSocket[] = [];
			const urls: string[] = [];
			const client = new CloudServicesClient({
				documentId: 'doc-1',
				endpoint: 'wss://example.test/collaboration/doc-1',
				clientId: 'alice',
				user: { id: 'alice', name: 'Alice' },
				tokenProvider: () => ({ value: 'jwt-1' }),
				socketFactory: url => {
					urls.push(url);
					const socket = new FakeSocket();
					sockets.push(socket);
					return socket;
				},
				collaboration: { sessionId: 'session-1', idFactory: () => 'request-1' },
			});

			await client.connect();
			expect(urls).toEqual(['wss://example.test/collaboration/doc-1?token=jwt-1']);
			sockets[0]!.emit('open');
			expect(sockets[0]!.sent.map(item => JSON.parse(item).type)).toEqual([
				AWARENESS_MESSAGE_TYPE,
				COLLABORATION_MESSAGE_TYPE,
				COLLABORATION_MESSAGE_TYPE,
			]);

			client.disconnect();
			expect(decodeAwarenessMessage(sockets[0]!.sent.at(-1)!)).toMatchObject({
				kind: 'remove',
				senderId: 'alice',
			});
			expect(sockets[0]!.closes).toEqual([{ code: 1000, reason: 'closed' }]);
		},
	},
];

test.describe(`P13 collaboration-foundation feature matrix (${P13_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P13_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P13_FEATURE_ROUNDS);
		for (const probe of P13_FEATURE_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async () => {
				await probe.run();
			});
		}
	}
});
