// SPDX-License-Identifier: MIT
//
// Per-pairing unit tests for the P0-S04b OT transform matrix.
// Each test exercises one row of the 6×6 cell-by-cell algebra defined in
// specs/phase-0/ot-minimum-viable.md §3.

import { describe, expect, test } from 'vitest';
import { Document } from '../../../src/model/document.js';
import { Element } from '../../../src/model/element.js';
import { Text } from '../../../src/model/text.js';
import { Position } from '../../../src/model/position.js';
import { Range } from '../../../src/model/range.js';
import { InsertOperation } from '../../../src/model/operation/insertoperation.js';
import { RemoveOperation } from '../../../src/model/operation/removeoperation.js';
import { AttributeOperation } from '../../../src/model/operation/attributeoperation.js';
import { MarkerOperation } from '../../../src/model/operation/markeroperation.js';
import { NoOperation } from '../../../src/model/operation/nooperation.js';
import { transform, type TransformContext } from '../../../src/model/operation/transform.js';

const STRONG: TransformContext = { aIsStrong: true };
const WEAK: TransformContext = { aIsStrong: false };

function newDoc() {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	return { doc, root };
}

function pos(parent: Element, offset: number) {
	return Position.fromParentAndOffset(parent, offset);
}

// =============================================================================
// 1. Insert × Insert
// =============================================================================

describe('Insert × Insert', () => {
	test('disjoint roots → a unchanged', () => {
		const { root: r1 } = newDoc();
		const { root: r2 } = newDoc();
		const a = new InsertOperation(1, pos(r1, 0), [new Text('a')], false);
		const b = new InsertOperation(1, pos(r2, 0), [new Text('b')], false);
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.root).toBe(r1);
		expect(a2.position.offset).toBe(0);
	});

	test('a before b → a unchanged', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p'), new Element('p'), new Element('p')]);
		const a = new InsertOperation(1, pos(root, 0), [new Text('a')], false);
		const b = new InsertOperation(1, pos(root, 2), [new Text('b')], false);
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});

	test('a after b → a shifts forward by b.width', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p'), new Element('p')]);
		const a = new InsertOperation(1, pos(root, 2), [new Text('a')], false);
		const b = new InsertOperation(1, pos(root, 0), [new Element('x'), new Element('y'), new Element('z')], false);
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(5); // 2 + 3
	});

	test('same position with aIsStrong → a stays', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new InsertOperation(1, pos(root, 0), [new Text('a')], false);
		const b = new InsertOperation(1, pos(root, 0), [new Text('b')], false);
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});

	test('same position with !aIsStrong → a shifts forward', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new InsertOperation(1, pos(root, 0), [new Text('aa')], false);
		const b = new InsertOperation(1, pos(root, 0), [new Text('bb')], false);
		const [a2] = transform(a, b, WEAK) as [InsertOperation];
		expect(a2.position.offset).toBe(2); // b width = 2
	});

	test('empty insert → identity', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new InsertOperation(1, pos(root, 0), [], false);
		const b = new InsertOperation(1, pos(root, 0), [new Text('b')], false);
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});
});

// =============================================================================
// 2. Insert × Remove and 3. Remove × Insert
// =============================================================================

describe('Insert × Remove', () => {
	test('insert before remove → unchanged', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c')]);
		const a = new InsertOperation(1, pos(root, 0), [new Text('x')], false);
		const b = new RemoveOperation(1, pos(root, 1), 2, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});

	test('insert after remove → shifts back', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c')]);
		const a = new InsertOperation(1, pos(root, 3), [new Text('x')], false);
		const b = new RemoveOperation(1, pos(root, 0), 2, pos(root, 5));
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(1);
	});

	test('insert inside remove range → insert becomes NoOp (sweep symmetry)', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c'), new Element('d')]);
		const a = new InsertOperation(1, pos(root, 2), [new Text('x')], false);
		const b = new RemoveOperation(1, pos(root, 1), 2, pos(root, 5));
		const [a2] = transform(a, b, STRONG);
		expect(a2!.type).toBe('noop');
	});
});

describe('Remove × Insert', () => {
	test('insert before remove → remove shifts forward', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c')]);
		const a = new RemoveOperation(1, pos(root, 1), 1, pos(root, 0));
		const b = new InsertOperation(1, pos(root, 0), [new Element('x'), new Element('y')], false);
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.sourcePosition.offset).toBe(3);
	});

	test('insert inside remove range → remove expands (P0-S04b simplification)', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c'), new Element('d')]);
		const a = new RemoveOperation(1, pos(root, 1), 2, pos(root, 5));
		const b = new InsertOperation(1, pos(root, 2), [new Element('x'), new Element('y')], false);
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.howMany).toBe(4); // 2 + 2
	});
});

// =============================================================================
// 4. Remove × Remove
// =============================================================================

describe('Remove × Remove', () => {
	function setup() {
		const { root } = newDoc();
		root._insertChild(0, [
			new Element('a'),
			new Element('b'),
			new Element('c'),
			new Element('d'),
			new Element('e'),
			new Element('f'),
		]);
		return root;
	}

	test('disjoint: a before b → unchanged', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 0), 2, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 4), 2, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.howMany).toBe(2);
		expect(a2.sourcePosition.offset).toBe(0);
	});

	test('disjoint: a after b → a.source shifts back by b.howMany', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 4), 2, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 0), 2, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.sourcePosition.offset).toBe(2);
	});

	test('identical ranges → a becomes NoOp', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 1), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 1), 3, pos(root, 0));
		const [a2] = transform(a, b, STRONG);
		expect(a2!.type).toBe('noop');
	});

	test('a contained in b → a becomes NoOp', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 2), 2, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 1), 4, pos(root, 0));
		const [a2] = transform(a, b, STRONG);
		expect(a2!.type).toBe('noop');
	});

	test('b strictly contained in a → a.howMany shrinks', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 1), 4, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 2), 2, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.sourcePosition.offset).toBe(1);
		expect(a2.howMany).toBe(2);
	});

	test('a overlaps b on the left → shrink to before-b portion', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 1), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 3), 2, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.sourcePosition.offset).toBe(1);
		expect(a2.howMany).toBe(2); // bStart=3 - aStart=1 = 2
	});

	test('a overlaps b on the right → trim left, anchor at bStart', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 1), 2, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.sourcePosition.offset).toBe(1);
		expect(a2.howMany).toBe(2);
	});

	test('forceWeakRemove + !aIsStrong on overlap → NoOp', () => {
		const root = setup();
		const a = new RemoveOperation(1, pos(root, 1), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 3), 2, pos(root, 0));
		const [a2] = transform(a, b, { aIsStrong: false, forceWeakRemove: true });
		expect(a2!.type).toBe('noop');
	});
});

// =============================================================================
// 5. Attribute × Attribute
// =============================================================================

describe('Attribute × Attribute', () => {
	function setup() {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p'), new Element('p'), new Element('p'), new Element('p')]);
		return root;
	}

	test('disjoint ranges → unchanged', () => {
		const root = setup();
		const ra = new Range(pos(root, 0), pos(root, 1));
		const rb = new Range(pos(root, 2), pos(root, 3));
		const a = new AttributeOperation(1, ra, 'k', null, 'v1');
		const b = new AttributeOperation(1, rb, 'k', null, 'v2');
		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.newValue).toBe('v1');
	});

	test('same range, different keys → independent', () => {
		const root = setup();
		const r = new Range(pos(root, 0), pos(root, 2));
		const a = new AttributeOperation(1, r, 'kA', null, 'v1');
		const b = new AttributeOperation(1, r, 'kB', null, 'v2');
		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.key).toBe('kA');
	});

	test('same range, same key, equal newValue → unchanged', () => {
		const root = setup();
		const r = new Range(pos(root, 0), pos(root, 2));
		const a = new AttributeOperation(1, r, 'k', null, 'v');
		const b = new AttributeOperation(1, r, 'k', null, 'v');
		const [a2] = transform(a, b, WEAK) as [AttributeOperation];
		expect(a2.type).toBe('attribute');
	});

	test('same range, same key, different newValue, aIsStrong → a wins', () => {
		const root = setup();
		const r = new Range(pos(root, 0), pos(root, 2));
		const a = new AttributeOperation(1, r, 'k', null, 'A');
		const b = new AttributeOperation(1, r, 'k', null, 'B');
		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.newValue).toBe('A');
	});

	test('same range, same key, different newValue, !aIsStrong → a becomes NoOp', () => {
		const root = setup();
		const r = new Range(pos(root, 0), pos(root, 2));
		const a = new AttributeOperation(1, r, 'k', null, 'A');
		const b = new AttributeOperation(1, r, 'k', null, 'B');
		const [a2] = transform(a, b, WEAK);
		expect(a2!.type).toBe('noop');
	});
});

// =============================================================================
// 6. Marker × {Insert, Remove, Attribute}
// =============================================================================

describe('Marker × X', () => {
	function setup() {
		const { doc, root } = newDoc();
		root._insertChild(0, [new Element('p'), new Element('p'), new Element('p'), new Element('p')]);
		return { doc, root };
	}

	test('marker × insert before marker → range shifts forward', () => {
		const { doc, root } = setup();
		const r = new Range(pos(root, 2), pos(root, 3));
		const a = new MarkerOperation(1, 'm', null, r, false, doc.markers);
		const b = new InsertOperation(1, pos(root, 0), [new Element('x'), new Element('y')], false);
		const [a2] = transform(a, b, STRONG) as [MarkerOperation];
		expect(a2.newRange!.start.offset).toBe(4);
		expect(a2.newRange!.end.offset).toBe(5);
	});

	test('marker × remove encompassing marker → range collapses → marker deleted', () => {
		const { doc, root } = setup();
		const r = new Range(pos(root, 1), pos(root, 2));
		const a = new MarkerOperation(1, 'm', null, r, false, doc.markers);
		const b = new RemoveOperation(1, pos(root, 0), 4, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [MarkerOperation];
		expect(a2.newRange).toBeNull();
	});

	test('marker × attribute → passes through', () => {
		const { doc, root } = setup();
		const r = new Range(pos(root, 0), pos(root, 2));
		const a = new MarkerOperation(1, 'm', null, r, false, doc.markers);
		const b = new AttributeOperation(1, r, 'k', null, 'v');
		const [a2] = transform(a, b, STRONG) as [MarkerOperation];
		expect(a2.newRange!.start.offset).toBe(0);
	});

	test('marker × marker → passes through', () => {
		const { doc, root } = setup();
		const r1 = new Range(pos(root, 0), pos(root, 1));
		const r2 = new Range(pos(root, 2), pos(root, 3));
		const a = new MarkerOperation(1, 'm1', null, r1, false, doc.markers);
		const b = new MarkerOperation(1, 'm2', null, r2, false, doc.markers);
		const [a2] = transform(a, b, STRONG) as [MarkerOperation];
		expect(a2.name).toBe('m1');
	});

	test('attribute × marker → attribute pass through', () => {
		const { doc, root } = setup();
		const r = new Range(pos(root, 0), pos(root, 2));
		const a = new AttributeOperation(1, r, 'k', null, 'v');
		const b = new MarkerOperation(1, 'm', null, r, false, doc.markers);
		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.type).toBe('attribute');
	});
});

// =============================================================================
// 7. NoOperation × * and * × NoOperation
// =============================================================================

describe('NoOperation × * and * × NoOperation', () => {
	test('noop × insert → noop unchanged', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new NoOperation(1);
		const b = new InsertOperation(1, pos(root, 0), [new Text('x')], false);
		const [a2] = transform(a, b, STRONG);
		expect(a2!.type).toBe('noop');
	});

	test('insert × noop → insert unchanged', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new InsertOperation(1, pos(root, 0), [new Text('x')], false);
		const b = new NoOperation(1);
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});

	test('remove × noop → remove unchanged', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new RemoveOperation(1, pos(root, 0), 1, pos(root, 0));
		const b = new NoOperation(1);
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.type).toBe('remove');
	});
});

// =============================================================================
// Edge-case coverage
// =============================================================================

describe('Edge cases', () => {
	test('Insert × Insert with empty b → a unchanged', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new InsertOperation(1, pos(root, 0), [new Text('a')], false);
		const b = new InsertOperation(1, pos(root, 0), [], false);
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});

	test('Insert × Remove with howMany=0 → a unchanged', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a')]);
		const a = new InsertOperation(1, pos(root, 0), [new Text('x')], false);
		const b = new RemoveOperation(1, pos(root, 0), 0, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.offset).toBe(0);
	});

	test('Insert × Remove cross-root → identity', () => {
		const { root: r1 } = newDoc();
		const { root: r2 } = newDoc();
		r1._insertChild(0, [new Element('a')]);
		r2._insertChild(0, [new Element('b')]);
		const a = new InsertOperation(1, pos(r1, 0), [new Text('x')], false);
		const b = new RemoveOperation(1, pos(r2, 0), 1, pos(r2, 0));
		const [a2] = transform(a, b, STRONG) as [InsertOperation];
		expect(a2.position.root).toBe(r1);
	});

	test('Remove × Insert cross-root → identity', () => {
		const { root: r1 } = newDoc();
		const { root: r2 } = newDoc();
		r1._insertChild(0, [new Element('a')]);
		r2._insertChild(0, [new Element('b')]);
		const a = new RemoveOperation(1, pos(r1, 0), 1, pos(r1, 0));
		const b = new InsertOperation(1, pos(r2, 0), [new Text('y')], false);
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.sourcePosition.root).toBe(r1);
	});

	test('Remove × Remove with b across different parent → shift by deletion', () => {
		const { root } = newDoc();
		const sub = new Element('div', undefined, [new Element('a'), new Element('b'), new Element('c')]);
		root._insertChild(0, [new Element('p'), new Element('p'), sub]);
		const a = new RemoveOperation(1, Position.fromParentAndOffset(sub, 0), 1, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 0), 1, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [RemoveOperation];
		expect(a2.sourcePosition.path[0]).toBe(1); // sub's parent-level path shifted from 2 → 1
	});

	test('Remove × Remove same parent, b extends after a (overlap-on-left) - aIsStrong=false + forceWeakRemove → NoOp', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c'), new Element('d')]);
		const a = new RemoveOperation(1, pos(root, 0), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 2), 2, pos(root, 0));
		const [a2] = transform(a, b, { aIsStrong: false, forceWeakRemove: true });
		expect(a2!.type).toBe('noop');
	});

	test('Marker × Remove with marker entirely past remove → range shifts back', () => {
		const { doc, root } = (function setup() {
			const { doc: d, root: r } = newDoc();
			r._insertChild(0, [new Element('p'), new Element('p'), new Element('p'), new Element('p')]);
			return { doc: d, root: r };
		})();
		const r = new Range(pos(root, 2), pos(root, 4));
		const a = new MarkerOperation(1, 'm', null, r, false, doc.markers);
		const b = new RemoveOperation(1, pos(root, 0), 1, pos(root, 0));
		const [a2] = transform(a, b, STRONG) as [MarkerOperation];
		expect(a2.newRange!.start.offset).toBe(1);
		expect(a2.newRange!.end.offset).toBe(3);
	});

	test('Marker with newRange=null × Insert → pass through unchanged', () => {
		const { doc, root } = newDoc();
		root._insertChild(0, [new Element('p')]);
		const a = new MarkerOperation(1, 'm', null, null, false, doc.markers);
		const b = new InsertOperation(1, pos(root, 0), [new Element('x')], false);
		const [a2] = transform(a, b, STRONG) as [MarkerOperation];
		expect(a2.newRange).toBeNull();
	});

	test('Attribute × Insert: empty insert → identity', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p'), new Element('p')]);
		const ra = new Range(pos(root, 0), pos(root, 2));
		const a = new AttributeOperation(1, ra, 'k', null, 'v');
		const b = new InsertOperation(1, pos(root, 1), [], false);
		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.range.end.offset).toBe(2);
	});

	test('Attribute × Insert: insert inside range → split into two attribute ops', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('a'), new Element('b'), new Element('c'), new Element('d')]);
		const ra = new Range(pos(root, 0), pos(root, 3));
		const a = new AttributeOperation(1, ra, 'k', null, 'v');
		const b = new InsertOperation(1, pos(root, 1), [new Element('x')], false);
		const result = transform(a, b, STRONG) as AttributeOperation[];
		expect(result).toHaveLength(2);
		expect(result[0]!.range.start.offset).toBe(0);
		expect(result[0]!.range.end.offset).toBe(1);
		expect(result[1]!.range.start.offset).toBe(2);
		expect(result[1]!.range.end.offset).toBe(4);
	});

	test('Attribute × Insert: cross-parent → identity', () => {
		const { root } = newDoc();
		const sub = new Element('div', undefined, [new Element('x')]);
		root._insertChild(0, [new Element('p'), sub]);
		const ra = new Range(pos(root, 0), pos(root, 1));
		const a = new AttributeOperation(1, ra, 'k', null, 'v');
		const b = new InsertOperation(1, Position.fromParentAndOffset(sub, 0), [new Element('y')], false);
		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.range.start.offset).toBe(0);
		expect(a2.range.end.offset).toBe(1);
	});

	test('Attribute × Attribute: cross-parent same key intersect → pass through', () => {
		// Build two separate ranges that span different parents (start and end
		// in DIFFERENT parents would be malformed; instead test disjoint ranges).
		const { root } = newDoc();
		root._insertChild(0, [new Element('p'), new Element('p'), new Element('p')]);
		const ra = new Range(pos(root, 0), pos(root, 1));
		const rb = new Range(pos(root, 1), pos(root, 2));
		const a = new AttributeOperation(1, ra, 'k', null, 'A');
		const b = new AttributeOperation(1, rb, 'k', null, 'B');
		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.newValue).toBe('A');
	});

	test('Attribute × Attribute: a-only-left preserved, overlap dies when !aIsStrong', () => {
		const { root } = newDoc();
		root._insertChild(0, [new Element('p'), new Element('p'), new Element('p'), new Element('p')]);
		const ra = new Range(pos(root, 0), pos(root, 3));
		const rb = new Range(pos(root, 1), pos(root, 4));
		const a = new AttributeOperation(1, ra, 'k', null, 'A');
		const b = new AttributeOperation(1, rb, 'k', null, 'B');
		const result = transform(a, b, WEAK) as AttributeOperation[];
		expect(result).toHaveLength(1);
		expect(result[0]!.range.start.offset).toBe(0);
		expect(result[0]!.range.end.offset).toBe(1);
	});

	test('Attribute × Attribute: a wraps b, both-side a-only preserved when !aIsStrong', () => {
		const { root } = newDoc();
		root._insertChild(0, [
			new Element('p'),
			new Element('p'),
			new Element('p'),
			new Element('p'),
			new Element('p'),
		]);
		const ra = new Range(pos(root, 0), pos(root, 5));
		const rb = new Range(pos(root, 2), pos(root, 3));
		const a = new AttributeOperation(1, ra, 'k', null, 'A');
		const b = new AttributeOperation(1, rb, 'k', null, 'B');
		const result = transform(a, b, WEAK) as AttributeOperation[];
		expect(result).toHaveLength(2);
		expect(result[0]!.range.start.offset).toBe(0);
		expect(result[0]!.range.end.offset).toBe(2);
		expect(result[1]!.range.start.offset).toBe(3);
		expect(result[1]!.range.end.offset).toBe(5);
	});
});
