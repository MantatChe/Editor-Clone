// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Document, Element, LiveRange, Position, Range, Text } from '../../src/model/index.js';

function buildDoc() {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	const para = new Element('p', undefined, [new Text('hello'), new Element('img'), new Text('world')]);
	root._insertChild(0, para);
	return { doc, root, para };
}

describe('Position', () => {
	it('rejects invalid paths', () => {
		const { root } = buildDoc();
		expect(() => new Position(root, [])).toThrow(RangeError);
		expect(() => new Position(root, [-1])).toThrow(RangeError);
		expect(() => new Position(root, [1.5])).toThrow(RangeError);
	});

	it('reports parent/offset/nodeBefore/nodeAfter/textNode/isAtStart/isAtEnd', () => {
		const { root, para } = buildDoc();
		const start = new Position(root, [0, 0]);
		const middle = new Position(root, [0, 2]);
		const afterImg = new Position(root, [0, 6]);
		expect(start.parent).toBe(para);
		expect(start.offset).toBe(0);
		expect(start.isAtStart).toBe(true);
		expect(start.isAtEnd).toBe(false);
		expect(middle.textNode).toBeInstanceOf(Text);
		expect(afterImg.nodeBefore).toBeInstanceOf(Element);
		expect(afterImg.nodeAfter).toBeInstanceOf(Text);
	});

	it('compareWith / isBefore / isAfter / getShiftedBy', () => {
		const { root } = buildDoc();
		const a = new Position(root, [0, 0]);
		const b = new Position(root, [0, 5]);
		expect(a.compareWith(b)).toBe('before');
		expect(b.compareWith(a)).toBe('after');
		expect(a.compareWith(a)).toBe('same');
		const other = new Position({ ...root } as never, [0, 0]);
		expect(a.compareWith(other)).toBe('different');
		expect(a.getShiftedBy(3).offset).toBe(3);
		expect(a.getShiftedBy(-99).offset).toBe(0);
	});

	it('fromParentAndOffset descends through nested elements', () => {
		const inner = new Element('span', undefined, [new Text('xy')]);
		const outer = new Element('p', undefined, [new Text('a'), inner]);
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, outer);
		const pos = Position.fromParentAndOffset(inner, 1);
		expect(pos.path).toEqual([0, 1, 1]);
	});
});

describe('Range', () => {
	it('rejects mismatched roots & inverted ranges', () => {
		const { root } = buildDoc();
		const p1 = new Position(root, [0, 0]);
		const p2 = new Position(root, [0, 3]);
		expect(() => new Range(p2, p1)).toThrow();
		const other = new Document().createRoot('$root', 'other');
		const p3 = new Position(other, [0]);
		expect(() => new Range(p1, p3)).toThrow();
	});

	it('isCollapsed / isFlat / containsPosition / containsRange', () => {
		const { root, para } = buildDoc();
		const r = new Range(new Position(root, [0, 0]), new Position(root, [0, 5]));
		expect(r.isCollapsed).toBe(false);
		expect(r.isFlat).toBe(true);
		expect(r.containsPosition(new Position(root, [0, 2]))).toBe(true);
		expect(r.containsPosition(new Position(root, [0, 5]))).toBe(false);
		const fullRange = Range.createIn(para);
		// Boundary-touching ranges are contained by default (#3890).
		expect(fullRange.containsRange(r)).toBe(true);
		expect(fullRange.containsRange(r, true)).toBe(true);
		const inner = new Range(new Position(root, [0, 1]), new Position(root, [0, 4]));
		expect(fullRange.containsRange(inner)).toBe(true);
	});

	it('createIn / createOn / createFromPositionAndShift', () => {
		const { root, para } = buildDoc();
		const inRange = Range.createIn(para);
		expect(inRange.start.offset).toBe(0);
		expect(inRange.end.offset).toBe(para.maxOffset);
		const onRange = Range.createOn(para);
		expect(onRange.start.path).toEqual([0]);
		expect(onRange.end.path).toEqual([1]);
		const fromShift = Range.createFromPositionAndShift(new Position(root, [0, 0]), 3);
		expect(fromShift.end.offset).toBe(3);
		const negShift = Range.createFromPositionAndShift(new Position(root, [0, 3]), -2);
		expect(negShift.start.offset).toBe(1);
	});

	it('getMinimalFlatRanges returns the input for already-flat ranges and slices multi-level ranges', () => {
		const { root, para } = buildDoc();
		const flat = new Range(new Position(root, [0, 0]), new Position(root, [0, 5]));
		expect(flat.getMinimalFlatRanges()).toHaveLength(1);
		const collapsed = new Range(new Position(root, [0, 0]));
		expect(collapsed.getMinimalFlatRanges()).toHaveLength(0);
		const cross = new Range(new Position(root, [0, 0]), new Position(root, [0, para.maxOffset]));
		expect(cross.getMinimalFlatRanges().length).toBeGreaterThan(0);
	});

	it('getWalker yields elementStart / elementEnd / text entries in document order', () => {
		const { root } = buildDoc();
		const r = Range.createIn(root);
		const events: string[] = [];
		for (const e of r.getWalker()) events.push(e.type);
		expect(events).toContain('elementStart');
		expect(events).toContain('elementEnd');
		expect(events.filter(e => e === 'text').length).toBeGreaterThan(0);
	});

	it('getWalker(singleCharacters) emits per-character TextProxy entries', () => {
		const { root } = buildDoc();
		const r = new Range(new Position(root, [0, 0]), new Position(root, [0, 5]));
		const chars: string[] = [];
		for (const e of r.getWalker({ singleCharacters: true })) {
			if (e.type === 'text') chars.push(e.item.data);
		}
		expect(chars).toEqual(['h', 'e', 'l', 'l', 'o']);
	});

	it('getIntersection returns null for non-overlapping or different roots', () => {
		const { root } = buildDoc();
		const r1 = new Range(new Position(root, [0, 0]), new Position(root, [0, 3]));
		const r2 = new Range(new Position(root, [0, 4]), new Position(root, [0, 5]));
		expect(r1.getIntersection(r2)).toBeNull();
		const r3 = new Range(new Position(root, [0, 2]), new Position(root, [0, 4]));
		expect(r1.getIntersection(r3)?.start.offset).toBe(2);
		const other = new Document().createRoot('$root', 'other');
		const r4 = new Range(new Position(other, [0]), new Position(other, [0]));
		expect(r1.getIntersection(r4)).toBeNull();
		expect(r1.isEqual(new Range(new Position(root, [0, 0]), new Position(root, [0, 3])))).toBe(true);
	});
});

describe('LiveRange', () => {
	it('detaches cleanly without throwing', () => {
		const { root } = buildDoc();
		const lr = new LiveRange(new Position(root, [0, 0]), new Position(root, [0, 1]));
		expect(lr.isDetached).toBe(false);
		lr.detach();
		expect(lr.isDetached).toBe(true);
	});
});
