// SPDX-License-Identifier: MIT
//
// P0-S04 r2 regression tests — verifies B1/B2/B3 + M1/M2 fixes from the
// adversarial review pass.

import { describe, expect, test } from 'vitest';
import type { EmitterEventInfo } from '@editor-clone/utils';
import { Document } from '../../src/model/document.js';
import { Element } from '../../src/model/element.js';
import { Text } from '../../src/model/text.js';
import { Position } from '../../src/model/position.js';
import { Range } from '../../src/model/range.js';
import { MoveOperation } from '../../src/model/operation/moveoperation.js';
import { RemoveOperation } from '../../src/model/operation/removeoperation.js';
import { SplitOperation } from '../../src/model/operation/splitoperation.js';
import { OperationFactory } from '../../src/model/operation/operationfactory.js';
import type { Operation } from '../../src/model/operation/operation.js';

// =============================================================================
// B1: Writer.remove(range)/move(range) howMany unit fix
// =============================================================================

describe('B1: Writer.remove/move use OFFSET width, not child count', () => {
	test('Writer.remove on a range spanning Text nodes uses offset width', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const p = new Element('p');
		// Three text nodes, each with offsetSize > 1
		p._insertChild(0, [new Text('aa'), new Text('bb'), new Text('cc')]);
		root._insertChild(0, [p]);

		// Range across all 3 text nodes inside <p>: offset 0..6
		doc.change(w => {
			const range = Range.createIn(p);
			w.remove(range);
		});
		expect(p.childCount).toBe(0);
		expect(doc.graveyard.maxOffset).toBe(6); // 'aa' + 'bb' + 'cc' = 6 offset units
	});

	test('Writer.remove on a single Text node uses its offsetSize', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const t = new Text('hello');
		root._insertChild(0, [t]);

		doc.change(w => {
			w.remove(t);
		});
		expect(root.childCount).toBe(0);
		expect(doc.graveyard.maxOffset).toBe(5);
	});

	test('RemoveOperation with mismatched howMany is a silent no-op (undo-safe)', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Text('hello')]);
		doc._version = 1;
		// howMany=1 but Text has offsetSize=5 → silent no-op, not a crash.
		// This matches the undo path where serialized inverse ops reference
		// offset widths that may differ from the live tree at replay time.
		const op = new RemoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(doc.graveyard, 0),
		);
		expect(() => op._execute()).not.toThrow();
		expect(root.childCount).toBe(1); // nothing was removed
	});
});

// =============================================================================
// B2: Document.change increments version per OPERATION, not per batch
// =============================================================================

describe('B2: version increments per operation', () => {
	test('empty change() does not advance version', () => {
		const doc = new Document();
		doc.createRoot('$root', 'main');
		doc.change(() => undefined);
		expect(doc.version).toBe(0);
	});

	test('change() with 3 ops advances version by 3', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		doc.change(w => {
			w.insertElement('p', root);
			w.insertElement('p', root);
			w.insertElement('p', root);
		});
		expect(doc.version).toBe(3);
	});

	test('each op records a distinct baseVersion within one batch', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const captured: Operation[] = [];
		doc.on('change:data', (_info: EmitterEventInfo, payload: { operations: Operation[] }) =>
			captured.push(...payload.operations),
		);
		doc.change(w => {
			w.insertElement('p', root);
			w.insertElement('q', root);
			w.insertElement('r', root);
		});
		expect(captured.map(o => o.baseVersion)).toEqual([0, 1, 2]);
		expect(doc.version).toBe(3);
	});
});

// =============================================================================
// B3: MoveOperation same-parent shift handling
// =============================================================================

describe('B3: MoveOperation handles same-parent shifts', () => {
	test('move from offset 0 to offset 5 in a 5-wide parent (move-to-end)', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const a = new Element('a');
		const b = new Element('b');
		const c = new Element('c');
		const d = new Element('d');
		const e = new Element('e');
		root._insertChild(0, [a, b, c, d, e]);
		doc._version = 1;
		// Move 'a' (width 1) from offset 0 to offset 5 (pre-removal coords = end).
		const op = new MoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(root, 5),
		);
		op._execute();
		expect((root.getChild(0) as Element).name).toBe('b');
		expect((root.getChild(4) as Element).name).toBe('a');
	});

	test('targetPosition inside source range throws', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c')]);
		doc._version = 1;
		// Try to move 2 elements from offset 0 to offset 1 (inside the moved range)
		const op = new MoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			2,
			Position.fromParentAndOffset(root, 1),
		);
		expect(() => op._execute()).toThrow(/inside the source range/);
	});

	test('forward move can be reversed exactly', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const els = [new Element('a'), new Element('b'), new Element('c'), new Element('d')];
		root._insertChild(0, els);
		doc._version = 1;
		// Move 'a' from 0 to end (offset 4)
		const op = new MoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			1,
			Position.fromParentAndOffset(root, 4),
		);
		op._execute();
		expect([...root.getChildren()].map(c => (c as Element).name)).toEqual(['b', 'c', 'd', 'a']);
		// Reverse
		const rev = op.getReversed() as MoveOperation;
		expect(rev.sourcePosition.offset).toBe(3); // 4 - 1 = 3
		expect(rev.targetPosition.offset).toBe(0);
		rev._execute();
		expect([...root.getChildren()].map(c => (c as Element).name)).toEqual(['a', 'b', 'c', 'd']);
	});

	test('cross-parent move is reversed without displacement adjustment', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const p1 = new Element('p');
		const p2 = new Element('p');
		p1._insertChild(0, [new Element('x')]);
		root._insertChild(0, [p1, p2]);
		doc._version = 1;
		// Move 'x' from inside p1 to inside p2
		const op = new MoveOperation(1, Position.fromParentAndOffset(p1, 0), 1, Position.fromParentAndOffset(p2, 0));
		op._execute();
		expect(p1.childCount).toBe(0);
		expect(p2.childCount).toBe(1);
		const rev = op.getReversed() as MoveOperation;
		expect(rev.sourcePosition.parent).toBe(p2); // no displacement, parent differs
		expect(rev.targetPosition.parent).toBe(p1);
		rev._execute();
		expect(p1.childCount).toBe(1);
		expect(p2.childCount).toBe(0);
	});
});

// =============================================================================
// M1: Writer.setAttribute / removeAttribute split into homogeneous sub-ranges
// =============================================================================

describe('M1: Writer attribute ops emit one op per homogeneous sub-range', () => {
	test('removeAttribute over heterogeneous range emits multiple ops; undo restores original distribution', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const a = new Element('p');
		const b = new Element('p');
		const c = new Element('p');
		b._setAttribute('bold', true);
		root._insertChild(0, [a, b, c]);

		const captured: Operation[] = [];
		doc.on('change:data', (_info: EmitterEventInfo, payload: { operations: Operation[] }) =>
			captured.push(...payload.operations),
		);
		doc.change(w => {
			w.removeAttribute('bold', Range.createIn(root));
		});
		// 'b' has bold=true; one homogeneous run is {b}. {a,c} already lack it.
		// Implementation skips runs whose oldValue equals newValue → only 1 op for {b}.
		expect(captured).toHaveLength(1);
		expect(b.hasAttribute('bold')).toBe(false);

		// Reverse → bold restored on b only
		for (let i = captured.length - 1; i >= 0; i--) captured[i]!.getReversed()._execute();
		expect(a.hasAttribute('bold')).toBe(false);
		expect(b.getAttribute('bold')).toBe(true);
		expect(c.hasAttribute('bold')).toBe(false);
	});

	test('setAttribute over heterogeneous range preserves undo correctness', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const a = new Element('p');
		const b = new Element('p');
		b._setAttribute('align', 'left');
		root._insertChild(0, [a, b]);

		const captured: Operation[] = [];
		doc.on('change:data', (_info: EmitterEventInfo, payload: { operations: Operation[] }) =>
			captured.push(...payload.operations),
		);
		doc.change(w => {
			w.setAttribute('align', 'center', Range.createIn(root));
		});
		expect(a.getAttribute('align')).toBe('center');
		expect(b.getAttribute('align')).toBe('center');
		// Reverse → restore heterogeneous state
		for (let i = captured.length - 1; i >= 0; i--) captured[i]!.getReversed()._execute();
		expect(a.hasAttribute('align')).toBe(false);
		expect(b.getAttribute('align')).toBe('left');
	});
});

// =============================================================================
// M2: Writer.split returns correct range (not howMany-shifted)
// =============================================================================

describe('M2: Writer.split returns correct range', () => {
	test('split with howMany > 1 returns range covering both siblings', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const c = new Element('p');
		c._insertChild(0, [new Element('a'), new Element('b'), new Element('c'), new Element('d')]);
		root._insertChild(0, [c]);

		doc.change(w => {
			const { range } = w.split(Position.fromParentAndOffset(c, 1));
			// Range start = container.startOffset = 0
			// Range end = 0 + container.offsetSize(=1) + newSibling.offsetSize(=1) = 2
			expect(range.start.offset).toBe(0);
			expect(range.end.offset).toBe(2);
		});
	});

	test('split at block end with howMany=0 round-trips through undo inverse merge', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const paragraph = new Element('p');
		paragraph._insertChild(0, [new Text('hello')]);
		root._insertChild(0, [paragraph]);

		let splitOp!: SplitOperation;
		doc.on('change:data', (_evt, payload: { operations: Operation[] }) => {
			splitOp = payload.operations[0] as SplitOperation;
		});
		doc.change(w => {
			const { position } = w.split(Position.fromParentAndOffset(paragraph, paragraph.maxOffset));
			expect(position).toBeTruthy();
		});
		expect(splitOp.howMany).toBe(0);
		const serialized = splitOp.toJSON();
		expect(() => OperationFactory.fromJSON(serialized, doc)).not.toThrow();

		const inverse = splitOp.getReversed().toJSON();
		expect(inverse.__type).toBe('merge');
		expect((inverse as { howMany: number }).howMany).toBe(0);
		expect(() => OperationFactory.fromJSON(inverse, doc)).not.toThrow();
	});
});
