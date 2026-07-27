// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	createCrdtTextDocument,
	createIndexedDbOfflineEditorStore,
	createMemoryOfflineEditorStore,
	insertCrdtText,
} from '../src/index.js';

describe('offline-first editor store', () => {
	it('persists html, CRDT state, and queued operations without aliasing caller objects', async () => {
		const base = createCrdtTextDocument('alice', '离线');
		const { document, operation } = insertCrdtText(base, 2, '编辑');
		const store = createMemoryOfflineEditorStore();

		await store.save({
			documentId: 'doc-1',
			html: '<p>离线编辑</p>',
			updatedAt: '2026-06-30T00:00:00.000Z',
			crdt: document,
			queuedOperations: [operation],
		});

		const loaded = await store.load('doc-1');
		expect(loaded?.html).toBe('<p>离线编辑</p>');
		expect(loaded?.crdt).toEqual(document);
		expect(loaded?.queuedOperations).toEqual([operation]);

		(loaded!.queuedOperations as unknown[]).length = 0;
		expect((await store.load('doc-1'))?.queuedOperations).toEqual([operation]);
	});

	it('lists, replaces, removes and clears snapshots deterministically', async () => {
		const store = createMemoryOfflineEditorStore([
			{ documentId: 'b', html: '<p>B</p>', updatedAt: '2026-06-30T00:00:00.000Z' },
			{ documentId: 'a', html: '<p>A</p>', updatedAt: '2026-06-30T00:00:00.000Z' },
		]);

		expect((await store.list()).map(snapshot => snapshot.documentId)).toEqual(['a', 'b']);
		await store.save({ documentId: 'a', html: '<p>A2</p>', updatedAt: '2026-06-30T00:00:01.000Z' });
		expect((await store.load('a'))?.html).toBe('<p>A2</p>');
		await store.remove('b');
		expect((await store.list()).map(snapshot => snapshot.documentId)).toEqual(['a']);
		await store.clear();
		expect(await store.list()).toEqual([]);
	});

	it('fails loudly when IndexedDB storage is requested outside a browser-like runtime', () => {
		expect(() => createIndexedDbOfflineEditorStore({ indexedDB: undefined })).toThrow(/IndexedDB/);
	});
});
