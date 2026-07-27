// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';
import { Document } from '../../src/model/document.js';
import { Element } from '../../src/model/element.js';
import { Position } from '../../src/model/position.js';
import { Range } from '../../src/model/range.js';
import { OperationFactory } from '../../src/model/operation/operationfactory.js';
import type { AttributeOperation } from '../../src/model/operation/attributeoperation.js';

function snapshot(doc: Document): string {
	return JSON.stringify(doc.getRoot()!.toJSON());
}

function r(doc: Document, startOff: number, endOff: number): Range {
	const root = doc.getRoot()!;
	return new Range(Position.fromParentAndOffset(root, startOff), Position.fromParentAndOffset(root, endOff));
}

describe('History', () => {
	test('records operations and retrieves by version', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');

		doc.change(w => w.insertElement('p', root));
		doc.change(w => w.insertElement('q', root));
		doc.change(w => w.insertElement('r', root));

		const op2 = doc.history.getOperation(2);
		expect(op2).not.toBeNull();
		expect(op2!.type).toBe('insert');

		const op4 = doc.history.getOperation(4);
		expect(op4).toBeNull();
	});

	test('getOperations returns range', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');

		doc.change(w => w.insertElement('a', root));
		doc.change(w => w.insertElement('b', root));
		doc.change(w => w.insertElement('c', root));

		const ops = doc.history.getOperations(1, 2);
		expect(ops).toHaveLength(2);
		expect(ops[0]!.type).toBe('insert');
		expect(ops[1]!.type).toBe('insert');
	});

	test('getOperations with empty range returns empty', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		doc.change(w => w.insertElement('p', root));

		expect(doc.history.getOperations(3, 2)).toHaveLength(0);
	});

	test('row 8912 / reference-editor#8143: getOperations follows operation versions even when the journal starts later', () => {
		const doc = new Document();
		doc.createRoot('$root', 'main');
		const opA = OperationFactory.fromJSON(
			{
				__type: 'insert',
				baseVersion: 10,
				position: { rootName: 'main', path: [0] },
				nodes: [{ __nodeType: 'element', name: 'a', children: [] }],
				shouldReceiveAttributes: false,
			},
			doc,
		);
		const opB = OperationFactory.fromJSON(
			{
				__type: 'insert',
				baseVersion: 12,
				position: { rootName: 'main', path: [0] },
				nodes: [{ __nodeType: 'element', name: 'b', children: [] }],
				shouldReceiveAttributes: false,
			},
			doc,
		);

		doc.history.addOperation(opA, 1);
		doc.history.addOperation(opB, 2);

		expect(doc.history.getOperation(11)?.baseVersion).toBe(10);
		expect(doc.history.getOperation(12)).toBeNull();
		expect(doc.history.getOperation(13)?.baseVersion).toBe(12);
		expect(doc.history.getOperations(11, 13).map(op => op.baseVersion)).toEqual([10, 12]);
		expect(doc.history.getBatchId(13)).toBe(2);
	});

	test('getUndoableOperations returns reversed ops in reverse order', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');

		doc.change(w => w.insertElement('a', root));
		doc.change(w => w.insertElement('b', root));
		doc.change(w => w.insertElement('c', root));

		const undoOps = doc.history.getUndoableOperations(1, 3);
		expect(undoOps).toHaveLength(3);
		// reversed means each op's reversal, in reverse order
		expect(undoOps[0]!.type).toBe('remove'); // reverse of 'c' insert → remove
		expect(undoOps[1]!.type).toBe('remove'); // reverse of 'b' insert → remove
		expect(undoOps[2]!.type).toBe('remove'); // reverse of 'a' insert → remove
	});

	test('applying undo ops returns to baseline', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const p = new Element('p');
		root._insertChild(0, [p]);
		const baseline = snapshot(doc);

		doc.change(w => w.insertElement('h1', root, 0));
		doc.change(w => {
			const r = doc.getRoot()!;
			w.insertElement('h2', r, 2);
		});

		expect(doc.version).toBe(2);

		const undoOps = doc.history.getUndoableOperations(1, doc.version);
		doc.change(_w => {
			for (const op of undoOps) {
				op._execute();
			}
		});

		expect(snapshot(doc)).toBe(baseline);
	});

	test('markOperationsAsUndone marks ops and getUndoableOperations skips them', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');

		doc.change(w => w.insertElement('a', root));
		doc.change(w => w.insertElement('b', root));
		doc.change(w => w.insertElement('c', root));

		const undoOps = doc.history.getUndoableOperations(1, 3);
		expect(undoOps).toHaveLength(3);

		// Mark op at version 2 as undone via its batch id (B2 fix).
		const batchId = doc.history.getBatchId(2);
		expect(batchId).not.toBeNull();
		doc.history.markOperationsAsUndone(2, 2);

		const remaining = doc.history.getUndoableOperations(1, 3);
		expect(remaining).toHaveLength(2);
	});

	test('markOperationsAsUndone with a multi-op batch marks the whole batch', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');

		// Single change() producing 3 ops → all share one batchId.
		doc.change(w => {
			w.insertElement('a', root);
			w.insertElement('b', root);
			w.insertElement('c', root);
		});

		expect(doc.history.length).toBe(3);
		const batchId = doc.history.getBatchId(2);
		expect(batchId).not.toBeNull();
		// All three ops share the same batchId.
		expect(doc.history.getBatchId(1)).toBe(batchId);
		expect(doc.history.getBatchId(3)).toBe(batchId);

		doc.history.markOperationsAsUndone(1, 3);
		const remaining = doc.history.getUndoableOperations();
		expect(remaining).toHaveLength(0);
	});

	test('serialized ops survive round-trip through OperationFactory', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const el = new Element('p');
		root._insertChild(0, [el]);

		doc.change(w => {
			w.setAttribute('lang', 'en', r(doc, 0, 1));
		});

		const op = doc.history.getOperation(1)!;
		expect(op.type).toBe('attribute');

		const raw = op.toJSON();
		const recreated = OperationFactory.fromJSON(raw, doc);
		expect(recreated.type).toBe('attribute');
		expect((recreated as AttributeOperation).key).toBe('lang');
	});
});
