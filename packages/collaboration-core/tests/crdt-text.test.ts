// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	applyCrdtTextOperation,
	createCrdtTextDocument,
	deleteCrdtText,
	forkCrdtTextDocument,
	getCrdtText,
	insertCrdtText,
	mergeCrdtTextDocuments,
} from '../src/index.js';

describe('CRDT text collaboration', () => {
	it('merges offline concurrent CJK inserts deterministically without a central version', () => {
		const seed = createCrdtTextDocument('seed');
		const alice = forkCrdtTextDocument(seed, 'alice');
		const bob = forkCrdtTextDocument(seed, 'bob');

		const aliceEdit = insertCrdtText(alice, 0, '中文');
		const bobEdit = insertCrdtText(bob, 0, '日本語');

		const aliceMerged = mergeCrdtTextDocuments(aliceEdit.document, bobEdit.document);
		const bobMerged = mergeCrdtTextDocuments(bobEdit.document, aliceEdit.document);

		expect(getCrdtText(aliceMerged)).toBe(getCrdtText(bobMerged));
		expect(getCrdtText(aliceMerged)).toContain('中文');
		expect(getCrdtText(aliceMerged)).toContain('日本語');
		expect(aliceMerged.atoms).toHaveLength(5);
	});

	it('treats tombstone deletes as winning over offline inserts and repeated sync', () => {
		const base = createCrdtTextDocument('seed', 'Hello');
		const alice = forkCrdtTextDocument(base, 'alice');
		const bob = forkCrdtTextDocument(base, 'bob');

		const deleted = deleteCrdtText(alice, 0, 1);
		const inserted = insertCrdtText(bob, 5, '!');
		const mergedOnce = mergeCrdtTextDocuments(base, deleted.document, inserted.document);
		const mergedTwice = mergeCrdtTextDocuments(mergedOnce, deleted.document, inserted.document);

		expect(getCrdtText(mergedOnce)).toBe('ello!');
		expect(getCrdtText(mergedTwice)).toBe('ello!');
		expect(mergedTwice.atoms).toHaveLength(6);
	});

	it('applies operation envelopes peer-to-peer so queued offline changes can replay later', () => {
		const alice = createCrdtTextDocument('alice', 'A');
		const bob = forkCrdtTextDocument(alice, 'bob');
		const a1 = insertCrdtText(alice, 1, '1');
		const b1 = insertCrdtText(bob, 1, '2');

		const aliceAfterBob = applyCrdtTextOperation(a1.document, b1.operation);
		const bobAfterAlice = applyCrdtTextOperation(b1.document, a1.operation);

		expect(getCrdtText(aliceAfterBob)).toBe(getCrdtText(bobAfterAlice));
		expect(getCrdtText(aliceAfterBob)).toMatch(/^A[12]{2}$/);
	});
});
