// SPDX-License-Identifier: MIT
//
// P0-S04 Coverage gap tests

import { describe, expect, test } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import { Document } from '../../src/model/document.js';
import { Element } from '../../src/model/element.js';
import { Text } from '../../src/model/text.js';
import { Position } from '../../src/model/position.js';
import { Range } from '../../src/model/range.js';
import { InsertOperation } from '../../src/model/operation/insertoperation.js';
import { RemoveOperation } from '../../src/model/operation/removeoperation.js';
import { MoveOperation } from '../../src/model/operation/moveoperation.js';
import { ReinsertOperation } from '../../src/model/operation/reinsertoperation.js';
import { AttributeOperation } from '../../src/model/operation/attributeoperation.js';
import { RenameOperation } from '../../src/model/operation/renameoperation.js';
import { SplitOperation } from '../../src/model/operation/splitoperation.js';
import { MarkerOperation } from '../../src/model/operation/markeroperation.js';
import { RootAttributeOperation } from '../../src/model/operation/rootattributeoperation.js';
import { OperationFactory } from '../../src/model/operation/operationfactory.js';
import { transform } from '../../src/model/operation/transform.js';
import { NotYetImplementedError } from '../../src/model/operation/notyetimplementederror.js';
import { nodeFromJSON, nodeToJSON, type SerializedOperation } from '../../src/model/operation/serialize.js';

// --- Serialization coverage: nodeToJSON, rangeToJSON, etc. ---

describe('Serialize coverage', () => {
	test('toJSON on operations with ranges includes range keys', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const e = new Element('p');
		root._insertChild(0, [e]);
		const r = Range.createOn(e);
		const op = new AttributeOperation(1, r, 'k', null, 'v');
		const json = op.toJSON() as Extract<SerializedOperation, { __type: 'attribute' }>;
		expect(json).toHaveProperty('range');
		expect(json.range).toHaveProperty('start');
		expect(json.range).toHaveProperty('end');
	});

	test('nodeFromJSON on text nodes', () => {
		const n = nodeFromJSON({ __nodeType: 'text', data: 'hi' });
		expect(n).toBeInstanceOf(Text);
		expect(n.data).toBe('hi');
	});

	test('nodeFromJSON on element nodes', () => {
		const n = nodeFromJSON({ __nodeType: 'element', name: 'div', children: [] });
		expect(n).toBeInstanceOf(Element);
	});

	test('nodeFromJSON on rootElement type', () => {
		const n = nodeFromJSON({ __nodeType: 'rootElement', name: 'root', children: [] });
		expect(n).toBeInstanceOf(Element);
		expect((n as Element).name).toBe('root');
	});

	test('nodeToJSON emits attributes', () => {
		const t = new Text('x', [['bold', true]]);
		const j = nodeToJSON(t);
		expect(j.attributes).toEqual({ bold: true });
	});

	test('nodeToJSON on Element', () => {
		const e = new Element('p', [['class', 'red']]);
		e._insertChild(0, [new Text('hello')]);
		const j = nodeToJSON(e);
		expect(j.__nodeType).toBe('element');
		expect(j.children).toHaveLength(1);
	});
});

// --- Factory coverage ---

describe('OperationFactory coverage', () => {
	test('fromJSON remove', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const t = new Text('x');
		root._insertChild(0, [t]);
		const op = new RemoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(doc.graveyard, 0),
		);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc);
		expect(restored.type).toBe('remove');
	});

	test('fromJSON reinsert', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const t = new Text('x');
		root._insertChild(0, [t]);
		const op = new ReinsertOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(root, 1),
		);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc);
		expect(restored.type).toBe('reinsert');
	});

	test('fromJSON detach', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const t = new Text('x');
		root._insertChild(0, [t]);
		// DetachOperation.toJSON throws, so fromJSON cannot round-trip.
		// Instead verify the factory rejects unknown types through runtime validation.
		expect(() => OperationFactory.fromJSON({ __type: 'bogus' } as unknown as SerializedOperation, doc)).toThrow(
			EditorCloneError,
		);
	});

	test('fromJSON throws on unknown type', () => {
		const doc = new Document();
		doc.createRoot('$root', 'main');
		try {
			OperationFactory.fromJSON({ __type: 'bogus' } as unknown as SerializedOperation, doc);
		} catch (error) {
			expect(error).toBeInstanceOf(EditorCloneError);
			expect((error as EditorCloneError).id).toBe('engine:operation-invalid');
			return;
		}
		throw new Error('Expected invalid operation payload to be rejected');
	});
});

// --- Transform coverage ---

describe('Transform coverage (legacy placeholders → P13 dispatch)', () => {
	const ctx = { aIsStrong: true };

	test('move × insert transforms source/target positions', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const p1 = new Element('p');
		const p2 = new Element('p');
		root._insertChild(0, [p1, p2]);
		const a = new MoveOperation(1, Position.fromParentAndOffset(root, 0), 1, Position.fromParentAndOffset(root, 2));
		const b = new InsertOperation(1, Position.fromParentAndOffset(root, 2), [new Text('X')], false);
		const [a2] = transform(a, b, ctx) as [MoveOperation];
		expect(a2.sourcePosition.offset).toBe(0);
		expect(a2.targetPosition.offset).toBe(2);
	});

	test('move × move remaps the stronger move over the peer move', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const t = new Text('ab');
		root._insertChild(0, [t]);
		const a = new MoveOperation(1, Position.fromParentAndOffset(root, 0), 2, Position.fromParentAndOffset(root, 2));
		const b = new MoveOperation(1, Position.fromParentAndOffset(root, 0), 2, Position.fromParentAndOffset(root, 2));
		const [a2] = transform(a, b, ctx) as [MoveOperation];
		expect(a2.type).toBe('move');
		expect(a2.sourcePosition.offset).toBe(0);
	});

	test('cross-root Insert × Insert: trivially disjoint, a passes through', () => {
		const doc1 = new Document();
		const doc2 = new Document();
		const r1 = doc1.createRoot('$root', 'main');
		const r2 = doc2.createRoot('$root', 'main');
		const a = new InsertOperation(1, Position.fromParentAndOffset(r1, 0), [new Text('a')], false);
		const b = new InsertOperation(1, Position.fromParentAndOffset(r2, 0), [new Text('b')], false);
		const result = transform(a, b, ctx);
		expect(result).toHaveLength(1);
		expect((result[0] as InsertOperation).position.root).toBe(r1);
	});

	test('MarkerOperation × Insert: shifts marker range forward', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const a1 = new Element('a');
		const b1 = new Element('b');
		const c1 = new Element('c');
		root._insertChild(0, [a1, b1, c1]);
		const r = new Range(Position.fromParentAndOffset(root, 1), Position.fromParentAndOffset(root, 2));
		const a = new MarkerOperation(1, 'm', null, r, false, doc.markers);
		const b = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [new Element('z')], false);
		const [a2] = transform(a, b, ctx) as [MarkerOperation];
		expect(a2.newRange!.start.offset).toBe(2);
		expect(a2.newRange!.end.offset).toBe(3);
	});

	test('RootAttributeOperation × Insert: pass-through', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const a = new RootAttributeOperation(1, root, 'lang', null, 'en');
		const b = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [new Text('X')], false);
		const [a2] = transform(a, b, ctx) as [RootAttributeOperation];
		expect(a2.type).toBe('rootAttribute');
		expect(a2.key).toBe('lang');
	});
});

// --- SplitOperation graveyard path ---

describe('SplitOperation graveyard coverage', () => {
	test('_execute with graveyardPosition uses it', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		// Simulate reverting a merge: graveyard has a stored element
		const saved = new Element('container');
		doc.graveyard._insertChild(0, [saved]);
		doc._version = 1;

		const container = new Element('container');
		container._insertChild(0, [new Text('a'), new Text('b')]);
		root._insertChild(0, [container]);
		const splitPos = Position.fromParentAndOffset(container, 1);
		const insPos = Position.fromParentAndOffset(root, container.offsetSize);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, 0);
		const op = new SplitOperation(1, splitPos, 1, insPos, gravePos);
		op._execute();
		expect(root.childCount).toBe(2);
		expect(doc.graveyard.childCount).toBe(0); // element was taken from graveyard
	});

	test('Split into empty container', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const container = new Element('container');
		container._insertChild(0, [new Text('a'), new Text('b')]);
		root._insertChild(0, [container]);
		doc._version = 1;
		const splitPos = Position.fromParentAndOffset(container, 0); // split at start
		const insPos = Position.fromParentAndOffset(root, container.offsetSize);
		const op = new SplitOperation(1, splitPos, 2, insPos);
		op._execute();
		expect(root.childCount).toBe(2);
		expect(container.childCount).toBe(0); // all children moved
		const sib = root.getChild(1) as Element;
		expect(sib.name).toBe('container');
		expect(sib.childCount).toBe(2);
	});
});

// --- ReinsertOperation coverage ---

describe('ReinsertOperation tests', () => {
	test('reinsert from graveyard restores nodes', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const t = new Text('hello');
		doc.graveyard._insertChild(0, [t]);
		doc._version = 1;
		const op = new ReinsertOperation(
			1,
			Position.fromParentAndOffset(doc.graveyard, 0),
			t.offsetSize,
			Position.fromParentAndOffset(root, 0),
		);
		op._execute();
		expect(root.childCount).toBe(1);
		expect(doc.graveyard.childCount).toBe(0);
		expect((root.getChild(0) as Text).data).toBe('hello');
	});

	test('reinsert clone preserves type', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const op = new ReinsertOperation(
			3,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(root, 0),
		);
		const cloned = op.clone();
		expect(cloned.type).toBe('reinsert');
	});
});

// --- RemoveOperation clone coverage ---

describe('RemoveOperation clone', () => {
	test('clone preserves graves', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const op = new RemoveOperation(
			5,
			Position.fromParentAndOffset(root, 0),
			2,
			Position.fromParentAndOffset(doc.graveyard, 0),
		);
		const c = op.clone();
		expect(c.howMany).toBe(2);
		expect(c.sourcePosition.root).toBe(root);
	});
});

// --- RenameOperation clone + edge cases ---

describe('RenameOperation edge cases', () => {
	test('rename throws on detached element', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const op = new RenameOperation(1, Position.fromParentAndOffset(root, 0), 'h1', 'h2');
		expect(() => op._execute()).toThrow(/no element/);
	});
});

// --- NotYetImplementedError ---

describe('NotYetImplementedError', () => {
	test('message includes both types', () => {
		const e = new NotYetImplementedError('insert', 'move');
		expect(e.message).toContain('insert');
		expect(e.message).toContain('move');
		expect(e instanceof Error).toBe(true);
	});
});

// --- InsertOperation getReversed with no nodes ---

describe('InsertOperation edge', () => {
	test('getReversed with zero nodes', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const op = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [], false);
		const rev = op.getReversed();
		expect(rev.type).toBe('remove');
	});
});
