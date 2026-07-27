// SPDX-License-Identifier: MIT
//
// P0-S04 Operation tests — every op _execute / getReversed / clone / serde

import { describe, expect, test } from 'vitest';
import type { EmitterEventInfo } from '@editor-clone/utils';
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
import { MergeOperation } from '../../src/model/operation/mergeoperation.js';
import { MarkerOperation } from '../../src/model/operation/markeroperation.js';
import { RootAttributeOperation } from '../../src/model/operation/rootattributeoperation.js';
import { NoOperation } from '../../src/model/operation/nooperation.js';
import { DetachOperation } from '../../src/model/operation/detachoperation.js';
import { OperationFactory } from '../../src/model/operation/operationfactory.js';
import { transform } from '../../src/model/operation/transform.js';
import type { Operation } from '../../src/model/operation/operation.js';

// ---------- InsertOperation ----------

describe('InsertOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	doc._version = 1;

	test('_execute inserts nodes', () => {
		const t = new Text('hello');
		const pos = Position.fromParentAndOffset(root, 0);
		const op = new InsertOperation(1, pos, [t], false);
		op._execute();
		expect(root.childCount).toBe(1);
		expect(root.getChild(0)).toBe(t);
	});

	test('getReversed returns RemoveOperation', () => {
		const t = new Text('bye');
		const pos = Position.fromParentAndOffset(root, root.childCount);
		const op = new InsertOperation(1, pos, [t], false);
		op._execute();
		const rev = op.getReversed();
		expect(rev.type).toBe('remove');
		expect(rev).toBeInstanceOf(RemoveOperation);
	});

	test('clone creates deep copy', () => {
		const pos = Position.fromParentAndOffset(root, 0);
		const op = new InsertOperation(5, pos, [new Text('x')], true);
		const c = op.clone();
		expect(c.type).toBe('insert');
		expect(c.baseVersion).toBe(5);
		expect(c.shouldReceiveAttributes).toBe(true);
	});

	test('toJSON / fromJSON round-trip', () => {
		const t = new Text('world');
		const pos = Position.fromParentAndOffset(root, 0);
		const op = new InsertOperation(3, pos, [t], false);
		const json = op.toJSON();
		expect(json).toHaveProperty('__type', 'insert');
		const restored = OperationFactory.fromJSON(json, doc) as InsertOperation;
		expect(restored.type).toBe('insert');
		expect(restored.nodes[0]).toBeInstanceOf(Text);
		expect((restored.nodes[0] as Text).data).toBe('world');
	});

	// cleanup for next describe blocks
	root._removeChildren(0, root.childCount);
});

// ---------- RemoveOperation ----------

describe('RemoveOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');

	test('_execute moves nodes to graveyard', () => {
		const t = new Text('abc');
		root._insertChild(0, [t]);
		doc._version = 2;
		const sourcePos = Position.fromParentAndOffset(root, 0);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset);
		// howMany is OFFSET width: Text('abc') has offsetSize=3.
		const op = new RemoveOperation(2, sourcePos, t.offsetSize, gravePos);
		op._execute();
		expect(root.childCount).toBe(0);
		expect(doc.graveyard.childCount).toBe(1);
	});

	test('getReversed returns ReinsertOperation', () => {
		const t = new Text('x');
		root._insertChild(0, [t]);
		doc._version = 3;
		const sourcePos = Position.fromParentAndOffset(root, 0);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset);
		const op = new RemoveOperation(3, sourcePos, t.offsetSize, gravePos);
		const rev = op.getReversed();
		expect(rev.type).toBe('reinsert');
		expect(rev).toBeInstanceOf(ReinsertOperation);
		root._removeChildren(0, root.childCount);
	});

	test('toJSON / fromJSON round-trip', () => {
		const t = new Text('x');
		root._insertChild(0, [t]);
		doc._version = 4;
		const sourcePos = Position.fromParentAndOffset(root, 0);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset);
		const op = new RemoveOperation(4, sourcePos, t.offsetSize, gravePos);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as RemoveOperation;
		expect(restored.type).toBe('remove');
		expect(restored.howMany).toBe(1);
		root._removeChildren(0, root.childCount);
		doc.graveyard._removeChildren(0, doc.graveyard.childCount);
	});
});

// ---------- MoveOperation ----------

describe('MoveOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');

	test('_execute moves nodes between siblings', () => {
		const a = new Text('a');
		const b = new Text('b');
		root._insertChild(0, [a, b]);
		doc._version = 1;
		// Move 'a' (offset 0, width 1) to after 'b' (target offset 2 in pre-removal coords).
		const op = new MoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(root, 2),
		);
		op._execute();
		expect((root.getChild(0) as Text).data).toBe('b');
		expect((root.getChild(1) as Text).data).toBe('a');
		root._removeChildren(0, root.childCount);
	});

	test('getReversed swaps source/target with displacement adjustment', () => {
		const op = new MoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(root, 2),
		);
		const rev = op.getReversed() as MoveOperation;
		expect(rev.type).toBe('move');
		// target=2 was >= src+howMany=1, so newSrc = 2 - 1 = 1
		expect(rev.sourcePosition.offset).toBe(1);
		expect(rev.targetPosition.offset).toBe(0);
	});

	test('toJSON / fromJSON round-trip', () => {
		const op = new MoveOperation(
			2,
			Position.fromParentAndOffset(root, 1),
			3,
			Position.fromParentAndOffset(root, 5),
		);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as MoveOperation;
		expect(restored.type).toBe('move');
		expect(restored.howMany).toBe(3);
	});
});

// ---------- AttributeOperation ----------

describe('AttributeOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');

	test('_execute sets attributes', () => {
		const e = new Element('paragraph');
		root._insertChild(0, [e]);
		doc._version = 1;
		const r = Range.createOn(e);
		const op = new AttributeOperation(1, r, 'align', null, 'left');
		op._execute();
		expect(e.getAttribute('align')).toBe('left');
		root._removeChildren(0, root.childCount);
	});

	test('_execute removes attribute when newValue is null', () => {
		const e = new Element('paragraph');
		e._setAttribute('align', 'left');
		root._insertChild(0, [e]);
		doc._version = 1;
		const r = Range.createOn(e);
		const op = new AttributeOperation(1, r, 'align', 'left', null);
		op._execute();
		expect(e.hasAttribute('align')).toBe(false);
		root._removeChildren(0, root.childCount);
	});

	test('_execute is no-op when values are equal', () => {
		const e = new Element('paragraph');
		e._setAttribute('align', 'left');
		root._insertChild(0, [e]);
		doc._version = 1;
		const r = Range.createOn(e);
		const op = new AttributeOperation(1, r, 'align', 'left', 'left');
		op._execute();
		expect(e.getAttribute('align')).toBe('left');
		root._removeChildren(0, root.childCount);
	});

	test('getReversed swaps values', () => {
		const e = new Element('p');
		root._insertChild(0, [e]);
		const r = Range.createOn(e);
		const op = new AttributeOperation(1, r, 'x', null, 'v');
		const rev = op.getReversed() as AttributeOperation;
		expect(rev.oldValue).toBe('v');
		expect(rev.newValue).toBe(null);
		root._removeChildren(0, root.childCount);
	});

	test('toJSON / fromJSON', () => {
		const e = new Element('p');
		root._insertChild(0, [e]);
		const r = Range.createOn(e);
		const op = new AttributeOperation(1, r, 'key', 1, 2);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as AttributeOperation;
		expect(restored.key).toBe('key');
		root._removeChildren(0, root.childCount);
	});
});

// ---------- RenameOperation ----------

describe('RenameOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	doc._version = 1;

	test('_execute renames element', () => {
		const e = new Element('h1');
		root._insertChild(0, [e]);
		const op = new RenameOperation(1, Position.fromParentAndOffset(root, 0), 'h1', 'h2');
		op._execute();
		expect((root.getChild(0) as Element).name).toBe('h2');
	});

	test('getReversed swaps names', () => {
		const op = new RenameOperation(1, Position.fromParentAndOffset(root, 0), 'a', 'b');
		const rev = op.getReversed() as RenameOperation;
		expect(rev.oldName).toBe('b');
		expect(rev.newName).toBe('a');
	});

	test('clone preserves names', () => {
		const op = new RenameOperation(3, Position.fromParentAndOffset(root, 0), 'x', 'y');
		const c = op.clone();
		expect(c.oldName).toBe('x');
		expect(c.newName).toBe('y');
		expect(c.baseVersion).toBe(3);
	});

	test('toJSON / fromJSON', () => {
		const op = new RenameOperation(1, Position.fromParentAndOffset(root, 0), 'div', 'section');
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as RenameOperation;
		expect(restored.oldName).toBe('div');
		expect(restored.newName).toBe('section');
	});
});

// ---------- SplitOperation ----------

describe('SplitOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	doc._version = 1;

	test('_execute splits element at position', () => {
		const container = new Element('container');
		container._insertChild(0, [new Text('a'), new Text('b')]);
		root._insertChild(0, [container]);
		const splitPos = Position.fromParentAndOffset(container, 1);
		const insertionPos = Position.fromParentAndOffset(root, container.offsetSize);
		const op = new SplitOperation(1, splitPos, 1, insertionPos);
		op._execute();
		expect(root.childCount).toBe(2);
		expect(container.childCount).toBe(1);
		expect((container.getChild(0) as Text).data).toBe('a');
		const sibling = root.getChild(1) as Element;
		expect(sibling.name).toBe('container');
		expect((sibling.getChild(0) as Text).data).toBe('b');
	});

	test('getReversed returns MergeOperation', () => {
		const container = new Element('p');
		container._insertChild(0, [new Text('a'), new Text('b')]);
		root._insertChild(0, [container]);
		const splitPos = Position.fromParentAndOffset(container, 1);
		const insertionPos = Position.fromParentAndOffset(root, container.offsetSize);
		const op = new SplitOperation(1, splitPos, 1, insertionPos);
		op._execute();
		const rev = op.getReversed();
		expect(rev.type).toBe('merge');
		expect(rev).toBeInstanceOf(MergeOperation);
	});

	test('toJSON / fromJSON', () => {
		const container = new Element('p');
		container._insertChild(0, [new Text('a')]);
		root._insertChild(0, [container]);
		const splitPos = Position.fromParentAndOffset(container, 1);
		const insertionPos = Position.fromParentAndOffset(root, container.offsetSize);
		const op = new SplitOperation(2, splitPos, 1, insertionPos);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as SplitOperation;
		expect(restored.howMany).toBe(1);
	});
});

// ---------- MergeOperation ----------

describe('MergeOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	doc._version = 1;

	test('_execute merges two sibling elements', () => {
		const a = new Element('p');
		a._insertChild(0, [new Text('Hello')]);
		const b = new Element('p');
		b._insertChild(0, [new Text('World')]);
		root._insertChild(0, [a, b]);
		const sourcePos = Position.fromParentAndOffset(root, 1);
		const targetEnd = Position.fromParentAndOffset(a, a.maxOffset);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset);
		const op = new MergeOperation(1, sourcePos, b.childCount, targetEnd, sourcePos, gravePos);
		op._execute();
		expect(root.childCount).toBe(1);
		expect(a.childCount).toBe(2);
		expect((a.getChild(0) as Text).data).toBe('Hello');
		expect((a.getChild(1) as Text).data).toBe('World');
	});

	test('_execute throws on different element names', () => {
		const a = new Element('p');
		const b = new Element('div');
		root._insertChild(0, [a, b]);
		const sourcePos = Position.fromParentAndOffset(root, 1);
		const targetEnd = Position.fromParentAndOffset(a, a.maxOffset);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset);
		const op = new MergeOperation(1, sourcePos, b.childCount, targetEnd, sourcePos, gravePos);
		expect(() => op._execute()).toThrow(/different names/);
	});

	test('getReversed returns SplitOperation', () => {
		const sourcePos = Position.fromParentAndOffset(root, 0);
		const targetEnd = Position.fromParentAndOffset(root, 0);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, 0);
		const op = new MergeOperation(1, sourcePos, 2, targetEnd, sourcePos, gravePos);
		const rev = op.getReversed();
		expect(rev.type).toBe('split');
		expect(rev).toBeInstanceOf(SplitOperation);
	});

	test('merge reversed by split restores merged sibling blocks', () => {
		const localDoc = new Document();
		const localRoot = localDoc.createRoot('$root', 'main');
		localDoc._version = 1;
		const left = new Element('p');
		left._insertChild(0, [new Text('A')]);
		const right = new Element('p');
		right._insertChild(0, [new Text('B')]);
		localRoot._insertChild(0, [left, right]);

		const sourcePos = Position.fromParentAndOffset(localRoot, 1);
		const targetEnd = Position.fromParentAndOffset(left, left.maxOffset);
		const gravePos = Position.fromParentAndOffset(localDoc.graveyard, localDoc.graveyard.maxOffset);
		const merge = new MergeOperation(1, sourcePos, right.childCount, targetEnd, sourcePos, gravePos);
		merge._execute();

		merge.getReversed()._execute();

		expect(localRoot.childCount).toBe(2);
		expect((localRoot.getChild(0) as Element).childCount).toBe(1);
		expect((localRoot.getChild(1) as Element).childCount).toBe(1);
		expect(((localRoot.getChild(0) as Element).getChild(0) as Text).data).toBe('A');
		expect(((localRoot.getChild(1) as Element).getChild(0) as Text).data).toBe('B');
	});

	test('toJSON / fromJSON', () => {
		const sourcePos = Position.fromParentAndOffset(root, 0);
		const targetEnd = Position.fromParentAndOffset(root, 0);
		const gravePos = Position.fromParentAndOffset(doc.graveyard, 0);
		const op = new MergeOperation(1, sourcePos, 1, targetEnd, sourcePos, gravePos);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as MergeOperation;
		expect(restored.howMany).toBe(1);
	});
});

// ---------- MarkerOperation ----------

describe('MarkerOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	doc._version = 1;

	test('_execute sets a marker', () => {
		const e = new Element('p');
		root._insertChild(0, [e]);
		const r = Range.createOn(e);
		const op = new MarkerOperation(1, 'bold', null, r, false, doc.markers);
		op._execute();
		expect(doc.markers.has('bold')).toBe(true);
	});

	test('_execute removes a marker when newRange is null', () => {
		const e = new Element('p');
		root._insertChild(0, [e]);
		const r = Range.createOn(e);
		const op1 = new MarkerOperation(1, 'bold', null, r, false, doc.markers);
		op1._execute();
		const op2 = new MarkerOperation(1, 'bold', r, null, false, doc.markers);
		op2._execute();
		expect(doc.markers.has('bold')).toBe(false);
	});

	test('getReversed swaps ranges', () => {
		const e = new Element('p');
		root._insertChild(0, [e]);
		const r = Range.createOn(e);
		const op = new MarkerOperation(1, 'x', null, r, false, doc.markers);
		const rev = op.getReversed() as MarkerOperation;
		expect(rev.oldRange).toBe(r);
		expect(rev.newRange).toBeNull();
	});
});

// ---------- RootAttributeOperation ----------

describe('RootAttributeOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	doc._version = 1;

	test('_execute sets root attribute', () => {
		const op = new RootAttributeOperation(1, root, 'lang', null, 'en');
		op._execute();
		expect(root.getAttribute('lang')).toBe('en');
	});

	test('_execute removes root attribute when value is null', () => {
		root._setAttribute('lang', 'en');
		const op = new RootAttributeOperation(2, root, 'lang', 'en', null);
		op._execute();
		expect(root.hasAttribute('lang')).toBe(false);
	});

	test('getReversed swaps values', () => {
		const op = new RootAttributeOperation(1, root, 'k', 'old', 'new');
		const rev = op.getReversed() as RootAttributeOperation;
		expect(rev.oldValue).toBe('new');
		expect(rev.newValue).toBe('old');
	});

	test('toJSON / fromJSON', () => {
		const op = new RootAttributeOperation(1, root, 'foo', null, 'bar');
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as RootAttributeOperation;
		expect(restored.key).toBe('foo');
	});
});

// ---------- NoOperation ----------

describe('NoOperation', () => {
	test('_execute does nothing', () => {
		const op = new NoOperation(1);
		expect(() => op._execute()).not.toThrow();
	});

	test('getReversed returns another NoOp', () => {
		const op = new NoOperation(1);
		expect(op.getReversed()).toBeInstanceOf(NoOperation);
	});

	test('toJSON / fromJSON', () => {
		const doc = new Document();
		doc.createRoot('$root', 'main');
		const op = new NoOperation(5);
		const json = op.toJSON();
		const restored = OperationFactory.fromJSON(json, doc) as NoOperation;
		expect(restored.type).toBe('noop');
		expect(restored.baseVersion).toBe(5);
	});
});

// ---------- DetachOperation ----------

describe('DetachOperation', () => {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	doc._version = 1;

	test('_execute removes nodes permanently', () => {
		const t = new Text('gone');
		root._insertChild(0, [t]);
		const op = new DetachOperation(1, Position.fromParentAndOffset(root, 0), t.offsetSize);
		op._execute();
		expect(root.childCount).toBe(0);
		expect(doc.graveyard.childCount).toBe(0);
	});

	test('getReversed throws', () => {
		const op = new DetachOperation(1, Position.fromParentAndOffset(root, 0), 1);
		expect(() => op.getReversed()).toThrow('irreversible');
	});

	test('toJSON throws', () => {
		const op = new DetachOperation(1, Position.fromParentAndOffset(root, 0), 1);
		expect(() => op.toJSON()).toThrow('not serializable');
	});
});

// ---------- Writer → Operations wiring ----------

describe('Writer emits operations', () => {
	test('insert pushes InsertOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			w.insertText('hello', root);
			ops.push(...doc._batch);
		});
		expect(ops).toHaveLength(1);
		expect(ops[0]).toBeInstanceOf(InsertOperation);
	});

	test('remove pushes RemoveOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			const t = w.insertText('x', root);
			w.remove(t);
			ops.push(...doc._batch);
		});
		expect(ops).toHaveLength(2);
		expect(ops[1]).toBeInstanceOf(RemoveOperation);
	});

	test('setAttribute pushes AttributeOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			const p = w.createElement('p');
			w.insert(p, root);
			w.setAttribute('class', 'red', p);
			ops.push(...doc._batch);
		});
		expect(ops[1]).toBeInstanceOf(AttributeOperation);
	});

	test('rename pushes RenameOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			const p = w.createElement('h1');
			w.insert(p, root);
			w.rename(p, 'h2');
			ops.push(...doc._batch);
		});
		expect(ops[1]).toBeInstanceOf(RenameOperation);
	});

	test('split pushes SplitOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			const c = w.createElement('container');
			w.insert(c, root);
			w.insertText('ab', c);
			w.split(Position.fromParentAndOffset(c, 1));
			ops.push(...doc._batch);
		});
		expect(ops.some(op => op instanceof SplitOperation)).toBe(true);
	});

	test('merge pushes MergeOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			const c = w.createElement('p');
			w.insert(c, root);
			w.insertText('x', c);
			const { position: afterSplit } = w.split(Position.fromParentAndOffset(c, 1));
			w.merge(afterSplit);
			ops.push(...doc._batch);
		});
		expect(ops[3]).toBeInstanceOf(MergeOperation);
	});

	test('addMarker pushes MarkerOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			const p = w.createElement('p');
			w.insert(p, root);
			const r = Range.createIn(root);
			w.addMarker('test', { range: r, usingOperation: true });
			ops.push(...doc._batch);
		});
		expect(ops[1]).toBeInstanceOf(MarkerOperation);
	});
});

// ---------- Property test: reversed ops restore state ----------

describe('Property: op sequence reversal', () => {
	test('insert then reverse remove restores document', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		doc.change(w => {
			w.insertText('hello', root);
			ops.push(...doc._batch);
		});
		expect((root.getChild(0) as Text).data).toBe('hello');
		for (let i = ops.length - 1; i >= 0; i--) {
			doc.change(_w => {
				const rev = ops[i]!.getReversed();
				rev._execute();
			});
		}
		expect(root.childCount).toBe(0);
	});

	test('attribute set + remove reversed restores state', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const ops: Operation[] = [];
		let p: Element;
		doc.change(w => {
			p = w.createElement('p');
			w.insert(p, root);
			w.setAttribute('align', 'center', p);
			ops.push(...doc._batch);
		});
		expect(p!.getAttribute('align')).toBe('center');
		for (let i = ops.length - 1; i >= 0; i--) {
			doc.change(_w => {
				const rev = ops[i]!.getReversed();
				rev._execute();
			});
		}
		expect(p!.hasAttribute('align')).toBe(false);
	});

	test('split reversed by merge restores document', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		doc._version = 1;
		const container = new Element('container');
		container._insertChild(0, [new Text('a'), new Text('b')]);
		root._insertChild(0, [container]);
		const splitPos = Position.fromParentAndOffset(container, 1);
		const insertionPos = Position.fromParentAndOffset(root, container.offsetSize);
		doc._version = 1;
		const split = new SplitOperation(1, splitPos, 1, insertionPos);
		split._execute();
		expect(root.childCount).toBe(2);
		// The reversed op should undo the split.
		const merge = split.getReversed();
		merge._execute();
		expect(root.childCount).toBe(1);
		expect((root.getChild(0) as Element).childCount).toBe(2);
	});
});

// ---------- transform() dispatch table (P0-S04b) ----------

describe('transform dispatch table', () => {
	const ctx = { aIsStrong: true };

	test('AttributeOperation × AttributeOperation: disjoint ranges pass through', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('p'), new Element('p'), new Element('p')]);
		const r1 = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1));
		const r2 = new Range(Position.fromParentAndOffset(root, 2), Position.fromParentAndOffset(root, 3));
		const a = new AttributeOperation(1, r1, 'k', null, 'v');
		const b = new AttributeOperation(1, r2, 'k', null, 'w');
		const result = transform(a, b, ctx);
		expect(result).toHaveLength(1);
	});

	test('NoOperation × NoOperation passes through', () => {
		const result = transform(new NoOperation(1), new NoOperation(1), ctx);
		expect(result).toHaveLength(1);
		expect(result[0]!.type).toBe('noop');
	});

	test('Insert × Insert: a after b shifts a forward', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('p'), new Element('p'), new Element('p')]);
		const a = new InsertOperation(1, Position.fromParentAndOffset(root, 2), [new Text('A')], false);
		const b = new InsertOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			[new Element('X'), new Element('Y')],
			false,
		);
		const [a2] = transform(a, b, ctx) as [InsertOperation];
		expect(a2.position.offset).toBe(4); // 2 + 2 (width of [X,Y])
	});

	test('Insert × Insert: same position with aIsStrong → a stays put', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('p')]);
		const a = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [new Text('A')], false);
		const b = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [new Text('B')], false);
		const [a2] = transform(a, b, { aIsStrong: true }) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});

	test('Insert × Insert: same position with !aIsStrong → a shifts forward', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('p')]);
		const a = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [new Text('A')], false);
		const b = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [new Text('B')], false);
		const [a2] = transform(a, b, { aIsStrong: false }) as [InsertOperation];
		expect(a2.position.offset).toBe(1);
	});

	test('P13 structural pairing handles SplitOperation × InsertOperation', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('p'), new Element('p')]);
		const split = new SplitOperation(
			1,
			Position.fromParentAndOffset(root, 1),
			1,
			Position.fromParentAndOffset(root, 2),
		);
		const ins = new InsertOperation(1, Position.fromParentAndOffset(root, 0), [new Text('x')], false);
		const [split2] = transform(split, ins, ctx) as [SplitOperation];
		expect(split2.type).toBe('split');
		expect(split2.splitPosition.offset).toBe(2);
	});
});

// ---------- change:data event ----------

describe('Document.change emits change:data', () => {
	test('event payload contains operation batch', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const events: Operation[][] = [];
		doc.on('change:data', (_info: EmitterEventInfo, payload: { operations: Operation[] }) =>
			events.push(payload.operations),
		);
		doc.change(w => {
			w.insertText('hello', root);
		});
		expect(events).toHaveLength(1);
		expect(events[0]).toHaveLength(1);
		expect(events[0]![0]!.type).toBe('insert');
	});

	test('row 13517 / reference-editor#14875: exposes public beforeChanges and afterChanges events', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const events: string[] = [];

		doc.on('beforeChanges', () => events.push('beforeChanges'));
		doc.on('change', () => events.push('change'));
		doc.on('change:data', () => events.push('change:data'));
		doc.on('afterChanges', () => events.push('afterChanges'));

		doc.change(w => {
			events.push('callback');
			w.insertText('hello', root);
		});

		expect(events).toEqual(['beforeChanges', 'callback', 'change', 'change:data', 'afterChanges']);
	});

	test('row 13517 / reference-editor#14875: nested changes share the outer public change cycle', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const events: string[] = [];

		doc.on('beforeChanges', () => events.push('beforeChanges'));
		doc.on('afterChanges', () => events.push('afterChanges'));

		doc.change(w => {
			w.insertText('a', root);
			doc.change(nestedWriter => nestedWriter.insertText('b', root, 'end'));
		});

		expect(events).toEqual(['beforeChanges', 'afterChanges']);
		expect([...root.getChildren()].map(child => (child instanceof Text ? child.data : '')).join('')).toBe('ab');
	});
});
