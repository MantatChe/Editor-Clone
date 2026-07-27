// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	type CollaborationAcceptedOperation,
	type CollaborationCatchUpMessage,
	type CollaborationOperationMessage,
	type CollaborationSerializedOperation,
} from '@editor-clone/collaboration-core';
import { DocumentSession } from '../src/index.js';
import type { CollaborationSnapshotRecord } from '../src/index.js';

function insertText(
	session: DocumentSession,
	text: string,
	baseVersion: number,
	offset = 0,
): CollaborationSerializedOperation {
	const root = session.document.getRoot('main');
	if (!root) throw new Error('missing root');
	return new model.operation.InsertOperation(
		baseVersion,
		model.Position.fromParentAndOffset(root, offset),
		[new model.Text(text)],
		false,
	).toJSON();
}

function operationMessage(
	session: DocumentSession,
	clientId: string,
	requestId: string,
	operation: CollaborationSerializedOperation,
): CollaborationOperationMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'operation',
		documentId: session.documentId,
		clientId,
		sentAt: 1_000,
		requestId,
		baseVersion: operation.baseVersion,
		operation,
	};
}

function rootText(session: DocumentSession): string {
	const root = session.document.getRoot('main');
	if (!root) throw new Error('missing root');
	return [...root.getChildren()].map(child => (child instanceof model.Text ? child.data : '')).join('');
}

describe('DocumentSession', () => {
	it('accepts operations, transforms stale operations, and broadcasts accepted remote operations', () => {
		const session = new DocumentSession({ documentId: 'doc-1', now: () => 10 });
		const remoteMessages: unknown[] = [];
		const aliceConnection = session.addConnection({
			clientId: 'alice',
			sessionId: 'a',
			send: msg => remoteMessages.push(msg),
		});

		const alice = session.handleClientMessage(
			operationMessage(session, 'alice', 'a-1', insertText(session, 'A', 0)),
			aliceConnection,
		);
		expect(alice.responses).toMatchObject([{ kind: 'ack', requestId: 'a-1', serverVersion: 1 }]);
		expect(session.version).toBe(1);
		expect(rootText(session)).toBe('A');

		const bob = session.handleClientMessage(operationMessage(session, 'bob', 'b-1', insertText(session, 'B', 0)));
		expect(bob.responses).toMatchObject([{ kind: 'ack', requestId: 'b-1', serverVersion: 2 }]);
		expect(bob.broadcasts).toMatchObject([{ kind: 'operation', requestId: 'b-1', clientId: 'bob' }]);
		expect(remoteMessages).toMatchObject([{ kind: 'operation', requestId: 'b-1', clientId: 'bob' }]);
		expect(session.version).toBe(2);
		expect(rootText(session)).toBe('BA');
	});

	it('returns catch-up batches and duplicate acknowledgements without replaying a request twice', () => {
		const session = new DocumentSession({ documentId: 'doc-1' });
		const message = operationMessage(session, 'alice', 'a-1', insertText(session, 'A', 0));
		const first = session.handleClientMessage(message);
		const duplicate = session.handleClientMessage(message);
		const catchup = session.handleClientMessage({
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'catchup',
			documentId: 'doc-1',
			clientId: 'carol',
			sentAt: 2_000,
			sinceVersion: 0,
		});

		expect(first.responses).toMatchObject([{ kind: 'ack', requestId: 'a-1', serverVersion: 1 }]);
		expect(duplicate.responses).toMatchObject([{ kind: 'ack', requestId: 'a-1', serverVersion: 1 }]);
		expect(session.version).toBe(1);
		expect((catchup.responses[0] as CollaborationCatchUpMessage).operations).toHaveLength(1);
		expect(catchup.responses[0]).toMatchObject({ kind: 'catchup', baseVersion: 0, serverVersion: 1 });
	});

	it('rejects base-version conflicts before mutating the document', () => {
		const session = new DocumentSession({ documentId: 'doc-1' });
		const staleFuture = operationMessage(session, 'alice', 'a-1', insertText(session, 'A', 0));
		const result = session.handleClientMessage({
			...staleFuture,
			baseVersion: 99,
			operation: { ...staleFuture.operation, baseVersion: 99 },
		});

		expect(result.responses[0]).toMatchObject({ kind: 'error', code: 'base-version-ahead', retryable: true });
		expect(session.version).toBe(0);
		expect(rootText(session)).toBe('');
	});

	it('persists snapshots through the adapter interface and can replay persisted operations', async () => {
		const saved: CollaborationSnapshotRecord[] = [];
		const session = new DocumentSession({
			documentId: 'doc-1',
			persistence: {
				saveSnapshot: record => {
					saved.push(record);
				},
			},
			snapshotEveryOperations: 1,
			now: () => 5_000,
		});
		const baseSnapshot = session.document.toSnapshot();
		const accepted = session.acceptOperation(
			operationMessage(session, 'alice', 'a-1', insertText(session, 'A', 0)),
		);
		await session.flushSnapshot();

		expect(saved.at(-1)).toMatchObject({ documentId: 'doc-1', version: 1, updatedAt: 5_000 });
		const restored = new DocumentSession({
			documentId: 'doc-1',
			snapshot: baseSnapshot,
			operations: accepted.accepted as readonly CollaborationAcceptedOperation[],
		});
		expect(restored.version).toBe(1);
		expect(rootText(restored)).toBe('A');
	});
});
