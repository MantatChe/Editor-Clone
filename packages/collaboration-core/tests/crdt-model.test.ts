// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { model } from '@editor-clone/engine';
import {
	applyCrdtModelOperation,
	createCrdtModelDocument,
	createCrdtModelRelativePosition,
	createMemoryOfflineEditorStore,
	crdtModelToSnapshot,
	deleteCrdtModelRange,
	forkCrdtModelDocument,
	insertCrdtModelNodes,
	mergeCrdtModelDocuments,
	pruneCrdtModelTombstones,
	resolveCrdtModelRelativePosition,
	setCrdtModelAttributes,
} from '../src/index.js';

const text = (data: string, attributes?: model.SnapshotAttributes): model.SerializedSnapshotText => ({
	__nodeType: 'text',
	data,
	...(attributes ? { attributes } : {}),
});

const element = (
	name: string,
	children: readonly model.SerializedSnapshotNode[] = [],
	attributes?: model.SnapshotAttributes,
): model.SerializedSnapshotElement => ({
	__nodeType: 'element',
	name,
	children,
	...(attributes ? { attributes } : {}),
});

const snapshot = (children: readonly model.SerializedSnapshotNode[]): model.DocumentSnapshot => ({
	schemaVersion: 1,
	version: 0,
	markers: [],
	roots: {
		main: {
			__nodeType: 'rootElement',
			rootName: 'main',
			name: '$root',
			children,
		},
	},
});

const mainChildren = (doc: ReturnType<typeof crdtModelToSnapshot>): readonly model.SerializedSnapshotNode[] =>
	doc.roots.main!.children;

describe('CRDT model collaboration', () => {
	it('starts with a writable main root when created without a snapshot', () => {
		const empty = createCrdtModelDocument('alice');
		const inserted = insertCrdtModelNodes(empty, { rootName: 'main', path: [0] }, [
			element('paragraph', [text('fresh')]),
		]);
		expect(mainChildren(crdtModelToSnapshot(inserted.document))).toEqual([element('paragraph', [text('fresh')])]);
	});

	it('merges rich document changes without a central OT version or external CRDT dependency', () => {
		const base = createCrdtModelDocument('seed', snapshot([element('paragraph', [text('你好 world')])]));
		const alice = forkCrdtModelDocument(base, 'alice');
		const bob = forkCrdtModelDocument(base, 'bob');

		const aliceBold = setCrdtModelAttributes(
			alice,
			{ start: { rootName: 'main', path: [0, 0] }, end: { rootName: 'main', path: [0, 2] } },
			{ bold: true },
		);
		const bobImage = insertCrdtModelNodes(bob, { rootName: 'main', path: [1] }, [
			element('imageBlock', [], { src: 'asset://cat.png', alt: 'cat' }),
		]);
		const bobTable = insertCrdtModelNodes(bobImage.document, { rootName: 'main', path: [2] }, [
			element('table', [element('tableRow', [element('tableCell', [element('paragraph', [text('Cell')])])])]),
		]);

		const aliceMerged = mergeCrdtModelDocuments(aliceBold.document, bobTable.document);
		const bobMerged = mergeCrdtModelDocuments(bobTable.document, aliceBold.document);
		expect(crdtModelToSnapshot(aliceMerged)).toEqual(crdtModelToSnapshot(bobMerged));

		const children = mainChildren(crdtModelToSnapshot(aliceMerged));
		expect(children.map(child => (child.__nodeType === 'element' ? child.name : child.__nodeType))).toEqual([
			'paragraph',
			'imageBlock',
			'table',
		]);
		const paragraph = children[0] as model.SerializedSnapshotElement;
		expect(paragraph.children).toEqual([text('你好', { bold: true }), text(' world')]);
	});

	it('uses deterministic LWW registers for concurrent mark changes', () => {
		const base = createCrdtModelDocument('seed', snapshot([element('paragraph', [text('abc')])]));
		const alice = setCrdtModelAttributes(
			forkCrdtModelDocument(base, 'alice'),
			{ start: { rootName: 'main', path: [0, 0] }, end: { rootName: 'main', path: [0, 1] } },
			{ highlight: 'yellow' },
		);
		const bob = setCrdtModelAttributes(
			forkCrdtModelDocument(base, 'bob'),
			{ start: { rootName: 'main', path: [0, 0] }, end: { rootName: 'main', path: [0, 1] } },
			{ highlight: 'green' },
		);

		const first = crdtModelToSnapshot(mergeCrdtModelDocuments(alice.document, bob.document));
		const second = crdtModelToSnapshot(mergeCrdtModelDocuments(bob.document, alice.document));
		expect(first).toEqual(second);
		const paragraph = mainChildren(first)[0] as model.SerializedSnapshotElement;
		expect(paragraph.children[0]).toEqual(text('a', { highlight: 'green' }));
	});

	it('prunes acknowledged tombstones for virtual rendering while preserving order through rewired anchors', () => {
		const base = createCrdtModelDocument(
			'seed',
			snapshot([
				element('paragraph', [text('one')]),
				element('paragraph', [text('two')]),
				element('paragraph', [text('three')]),
			]),
		);
		const inserted = insertCrdtModelNodes(base, { rootName: 'main', path: [2] }, [
			element('paragraph', [text('inserted')]),
		]);
		const deleted = deleteCrdtModelRange(inserted.document, {
			start: { rootName: 'main', path: [1] },
			end: { rootName: 'main', path: [2] },
		});

		const beforePrune = mainChildren(crdtModelToSnapshot(deleted.document));
		expect(beforePrune.map(child => (child as model.SerializedSnapshotElement).children[0])).toEqual([
			text('one'),
			text('inserted'),
			text('three'),
		]);

		const pruned = pruneCrdtModelTombstones(deleted.document, { acknowledgedClocks: { seed: 1_000 } });
		expect(pruned.removed.length).toBeGreaterThan(0);
		const afterPrune = mainChildren(crdtModelToSnapshot(pruned.document));
		expect(afterPrune).toEqual(beforePrune);
		expect(pruned.document.items.some(item => item.deleted)).toBe(false);
	});

	it('keeps relative positions valid across delete and tombstone compaction', () => {
		const base = createCrdtModelDocument(
			'seed',
			snapshot([element('paragraph', [text('one')]), element('paragraph', [text('two')])]),
		);
		const relative = createCrdtModelRelativePosition(base, { rootName: 'main', path: [1] }, 'before');
		const deleted = deleteCrdtModelRange(base, {
			start: { rootName: 'main', path: [0] },
			end: { rootName: 'main', path: [1] },
		});
		const pruned = pruneCrdtModelTombstones(deleted.document, { acknowledgedClocks: { seed: 1_000 } });

		expect(resolveCrdtModelRelativePosition(pruned.document, relative)).toEqual({ rootName: 'main', path: [0] });
	});

	it('applies CRDT operation envelopes peer-to-peer and persists them in the offline store', async () => {
		const base = createCrdtModelDocument('alice', snapshot([element('paragraph', [text('离线')])]));
		const bob = forkCrdtModelDocument(base, 'bob');
		const bobInsert = insertCrdtModelNodes(bob, { rootName: 'main', path: [1] }, [
			element('paragraph', [text('图片和表格稍后同步')]),
		]);
		const aliceAfterBob = applyCrdtModelOperation(base, bobInsert.operation);
		expect(crdtModelToSnapshot(aliceAfterBob)).toEqual(crdtModelToSnapshot(bobInsert.document));

		const store = createMemoryOfflineEditorStore();
		await store.save({
			documentId: 'doc-crdt',
			html: '<p>离线</p>',
			updatedAt: '2026-07-01T00:00:00.000Z',
			crdt: bobInsert.document,
			queuedOperations: [bobInsert.operation],
		});
		const loaded = await store.load('doc-crdt');
		expect(loaded?.crdt).toEqual(bobInsert.document);
		expect(loaded?.queuedOperations).toEqual([bobInsert.operation]);
	});
});
