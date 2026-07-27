// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
	Document,
	DocumentFragment,
	Element,
	LiveRange,
	Position,
	Range,
	Schema,
	Selection,
	Text,
} from '../../src/model/index.js';

describe('coverage — Node / DocumentFragment edge cases', () => {
	it('Detached Node: index/startOffset/endOffset all return null', () => {
		const t = new Text('x');
		expect(t.parent).toBeNull();
		expect(t.index).toBeNull();
		expect(t.startOffset).toBeNull();
		expect(t.endOffset).toBeNull();
		expect(t.getPath()).toEqual([]);
		expect(t.isAttached()).toBe(false);
	});

	it('Node.getCommonAncestor returns null when trees are disjoint and includeSelf works', () => {
		const a = new Text('a');
		const b = new Text('b');
		const e = new Element('p', undefined, [a]);
		expect(a.getCommonAncestor(b)).toBeNull();
		expect(e.getCommonAncestor(a, { includeSelf: true })).toBe(e);
	});

	it('DocumentFragment read APIs cover getChildren/Index/StartOffset/AtOffset/offsetToIndex', () => {
		const a = new Text('aa');
		const b = new Element('p', undefined, [new Text('cd')]);
		const c = new Text('ef');
		const frag = new DocumentFragment([a, b, c]);
		expect(frag.getChildIndex(b)).toBe(1);
		expect(frag.getChildStartOffset(b)).toBe(2);
		expect(frag.getChildAtOffset(2)).toBe(b);
		expect(frag.getChildAtOffset(-1)).toBeUndefined();
		expect(frag.getChildAtOffset(999)).toBeUndefined();
		expect(frag.offsetToIndex(0)).toBe(0);
		expect(frag.offsetToIndex(2)).toBe(1);
		expect(frag.offsetToIndex(5)).toBe(3);
		expect(() => frag.offsetToIndex(99)).toThrow();
		expect([...frag.getChildren()].length).toBe(3);
		// Missing-node accessors return null.
		const stray = new Text('not-in-frag');
		expect(frag.getChildIndex(stray)).toBeNull();
		expect(frag.getChildStartOffset(stray)).toBeNull();
	});

	it('DocumentFragment._removeChildren returns nodes and clears parent', () => {
		const frag = new DocumentFragment([new Text('a'), new Text('b')]);
		const removed = frag._removeChildren(0, 2);
		expect(removed.length).toBe(2);
		expect(removed[0]!.parent).toBeNull();
		expect(frag.childCount).toBe(0);
		expect(frag.isEmpty).toBe(true);
	});
});

describe('coverage — Position edge cases', () => {
	it('Position throws when path descends into a Text node', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Text('abc'));
		expect(() => new Position(root, [0, 0]).parent).toThrow(RangeError);
	});

	it('Position.nodeBefore is null at offset 0; textNode is null at boundaries', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const p = new Element('p', undefined, [new Text('abc')]);
		root._insertChild(0, p);
		const atStart = new Position(root, [0, 0]);
		expect(atStart.nodeBefore).toBeNull();
		expect(atStart.textNode).toBeNull();
		const atEnd = new Position(root, [0, 3]);
		expect(atEnd.nodeAfter).toBeNull();
	});
});

describe('coverage — Range edge cases', () => {
	it('Range.getMinimalFlatRanges handles cross-element ranges', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('aaa')]));
		root._insertChild(1, new Element('p', undefined, [new Text('bbb')]));
		const r = new Range(new Position(root, [0, 1]), new Position(root, [1, 2]));
		const flats = r.getMinimalFlatRanges();
		expect(flats.length).toBeGreaterThan(1);
		// All flat ranges should be flat.
		expect(flats.every(f => f.isFlat)).toBe(true);
	});

	it('Range.getWalker handles cross-element ranges via minimal flats', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('aa')]));
		root._insertChild(1, new Element('p', undefined, [new Text('bb')]));
		const r = new Range(new Position(root, [0, 0]), new Position(root, [1, 2]));
		const types: string[] = [];
		for (const e of r.getWalker()) types.push(e.type);
		expect(types).toContain('text');
	});

	it('Range.containsRange returns false for foreign roots', () => {
		const docA = new Document();
		const docB = new Document();
		const a = docA.createRoot('$root', 'a');
		const b = docB.createRoot('$root', 'b');
		a._insertChild(0, new Element('p', undefined, [new Text('xx')]));
		b._insertChild(0, new Element('p', undefined, [new Text('xx')]));
		const rA = new Range(new Position(a, [0, 0]), new Position(a, [0, 2]));
		const rB = new Range(new Position(b, [0, 0]), new Position(b, [0, 2]));
		expect(rA.containsRange(rB)).toBe(false);
		expect(rA.containsRange(rB, true)).toBe(false);
	});
});

describe('coverage — LiveRange', () => {
	it('events emitter is reachable and detach is idempotent', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Text('x'));
		const lr = new LiveRange(new Position(root, [0]), new Position(root, [1]));
		expect(lr.events).toBeDefined();
		lr.detach();
		lr.detach();
		expect(lr.isDetached).toBe(true);
	});
});

describe('coverage — Schema edge cases', () => {
	it('Schema cyclic inheritAllFrom is tolerated (cycle break)', () => {
		const s = new Schema();
		s.register('a', { inheritAllFrom: 'b' });
		s.register('b', { inheritAllFrom: 'a' });
		expect(s.isRegistered('a')).toBe(true);
		expect(s.getDefinition('a')).toBeDefined();
		expect(s.getDefinition('b')).toBeDefined();
	});

	it('checkAttribute on Text node uses $text definition', () => {
		const s = new Schema();
		s.extend('$text', { allowAttributes: ['bold'] });
		expect(s.checkAttribute(new Text(''), 'bold')).toBe(true);
		expect(s.checkAttribute(new Text(''), 'unknown')).toBe(false);
	});

	it('inheritTypesFrom transfers type flags only', () => {
		const s = new Schema();
		s.register('inlineOne', { inheritTypesFrom: '$inlineObject' });
		expect(s.isInline('inlineOne')).toBe(true);
		expect(s.isObject('inlineOne')).toBe(true);
	});
});

describe('coverage — Selection edge cases', () => {
	it('setTo([Range, Range]) accepts arrays', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('xxx')]));
		const r1 = new Range(new Position(root, [0, 0]), new Position(root, [0, 1]));
		const r2 = new Range(new Position(root, [0, 1]), new Position(root, [0, 2]));
		const sel = new Selection();
		sel.setTo([r1, r2], { backward: true });
		expect(sel.rangeCount).toBe(2);
		expect(sel.isBackward).toBe(true);
		// `anchor` for multi-range backward selection picks last range's end.
		expect(sel.anchor?.offset).toBe(2);
		expect(sel.focus?.offset).toBe(1);
	});

	it('setTo throws on unsupported targets', () => {
		const sel = new Selection();
		expect(() => sel.setTo({ wat: 1 } as unknown as Range)).toThrow();
	});

	it('setTo({node}) without parent throws', () => {
		const sel = new Selection();
		const detached = new Text('x');
		expect(() => sel.setTo({ node: detached })).toThrow();
	});

	it('setAttribute twice with same value does not refire', () => {
		const sel = new Selection();
		let fires = 0;
		sel.on('change:attribute:k', () => {
			fires += 1;
		});
		sel.setAttribute('k', 1);
		sel.setAttribute('k', 1);
		expect(fires).toBe(1);
	});

	it('isCollapsed returns false when at least one range is expanded', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('aaa')]));
		const collapsed = new Range(new Position(root, [0, 0]));
		const expanded = new Range(new Position(root, [0, 0]), new Position(root, [0, 2]));
		const sel = new Selection();
		sel.setTo([collapsed, expanded]);
		expect(sel.isCollapsed).toBe(false);
	});

	it('isCollapsed returns false for multiple collapsed ranges', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('aaa')]));
		root._insertChild(1, new Element('p', undefined, [new Text('bbb')]));
		const first = new Range(new Position(root, [0, 0]));
		const second = new Range(new Position(root, [1, 0]));
		const sel = new Selection();

		sel.setTo([first, second]);

		expect(sel.rangeCount).toBe(2);
		expect(sel.isCollapsed).toBe(false);
	});

	it('Position.textNode returns the containing Text when offset is interior to it', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Text('hello'));
		const p = new Position(root, [2]);
		expect(p.textNode).toBeInstanceOf(Text);
	});
});

describe('coverage — Writer attribute walker on elements', () => {
	it('setAttribute over a Range that contains an Element sets it on the element too', () => {
		const doc = new Document();
		const root = doc.createRoot();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			w.insertText('aa', p, 'end');
			w.insertElement('img', p, 'end');
			w.insertText('bb', p, 'end');
			w.setAttribute('mark', 1, w.createRangeIn(p));
			const img = p.getChild(1)!;
			expect(img.getAttribute('mark')).toBe(1);
		});
	});
});

describe('coverage — §4B F5 fix: graveyard works on non-main roots', () => {
	it('Writer.remove(node) on a non-main root still preserves the node in graveyard', () => {
		const doc = new Document();
		const header = doc.createRoot('$root', 'header');
		doc.change(w => {
			const el = w.insertElement('h1', header, 'end');
			w.insertText('title', el, 'end');
			w.remove(el);
			expect(el.parent).toBe(doc.graveyard);
		});
	});
});

describe('coverage — §4B F18 fix: nodeBefore/After return null inside a Text', () => {
	it('Position interior to a Text reports nodeBefore=null and nodeAfter=null', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('hello')]));
		const interior = new Position(root, [0, 2]);
		expect(interior.nodeBefore).toBeNull();
		expect(interior.nodeAfter).toBeNull();
	});

	it('Position at a Text boundary reports the Text on both sides', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('ab'), new Text('cd')]));
		const between = new Position(root, [0, 2]);
		expect(between.nodeBefore).toBeInstanceOf(Text);
		expect(between.nodeAfter).toBeInstanceOf(Text);
	});
});

describe('coverage — §4B F22 fix: getMinimalFlatRanges handles multi-level ranges', () => {
	it('Two sibling paragraphs: produces exactly two flat ranges with correct endpoints', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const para0 = new Element('p', undefined, [new Text('aaa')]);
		const para1 = new Element('p', undefined, [new Text('bbb')]);
		root._insertChild(0, para0);
		root._insertChild(1, para1);

		const r = new Range(new Position(root, [0, 1]), new Position(root, [1, 2]));
		const flats = r.getMinimalFlatRanges();
		expect(flats).toHaveLength(2);
		expect(flats.every(f => f.isFlat)).toBe(true);
		expect(flats[0]!.start.path).toEqual([0, 1]);
		expect(flats[0]!.end.path).toEqual([0, 3]);
		expect(flats[1]!.start.path).toEqual([1, 0]);
		expect(flats[1]!.end.path).toEqual([1, 2]);
	});

	it('Three-deep ascend + descend produces correct flat segments', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const inner0 = new Element('span', undefined, [new Text('xx')]);
		const inner1 = new Element('span', undefined, [new Text('yy')]);
		const inner2 = new Element('span', undefined, [new Text('zz')]);
		root._insertChild(0, new Element('p', undefined, [inner0, inner1]));
		root._insertChild(1, new Element('p', undefined, [inner2]));

		// Range from middle of inner0 ((0, 0, 1)) to middle of inner2 ((1, 0, 1)).
		const r = new Range(new Position(root, [0, 0, 1]), new Position(root, [1, 0, 1]));
		const flats = r.getMinimalFlatRanges();
		expect(flats.every(f => f.isFlat)).toBe(true);
		// Every flat range must be strictly inside (or equal to) the parent range.
		for (const f of flats) {
			expect(f.start.isBefore(r.end) || f.start.isEqual(r.end)).toBe(true);
			expect(f.end.isBefore(r.end) || f.end.isEqual(r.end)).toBe(true);
			expect(f.start.isAfter(r.start) || f.start.isEqual(r.start)).toBe(true);
		}
		// The very first segment must begin at the original start.
		expect(flats[0]!.start.path).toEqual([0, 0, 1]);
		// The very last segment must end at the original end.
		expect(flats[flats.length - 1]!.end.path).toEqual([1, 0, 1]);
	});

	it('Walker over a cross-element range visits at least one text segment in each parent', () => {
		// NOTE: the per-flat-range walker does NOT currently emit elementEnd / elementStart
		// at the seam between two sibling top-level elements. That's a known limitation
		// to be addressed in P0-S05 (Differ) where boundary signals are required.
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('aa')]));
		root._insertChild(1, new Element('p', undefined, [new Text('bb')]));
		const r = new Range(new Position(root, [0, 1]), new Position(root, [1, 1]));
		const textSegments: string[] = [];
		for (const e of r.getWalker()) {
			if (e.type === 'text') textSegments.push(e.item.data);
		}
		expect(textSegments).toEqual(['a', 'b']);
	});
});

describe('coverage — Writer guards', () => {
	it('Writer.remove on detached node throws', () => {
		const doc = new Document();
		doc.createRoot();
		const orphan = new Text('z');
		doc.change(w => {
			expect(() => w.remove(orphan)).toThrow();
		});
	});

	it('Writer.rename on detached element throws', () => {
		const doc = new Document();
		doc.createRoot();
		doc.change(w => {
			const el = new Element('x');
			expect(() => w.rename(el, 'y')).toThrow();
		});
	});

	it('Writer.split on top-level throws (no grandparent)', () => {
		const doc = new Document();
		const root = doc.createRoot();
		doc.change(w => {
			expect(() => w.split(new Position(root, [0]))).toThrow();
		});
	});

	it('Writer.merge requires elements on both sides', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Text('ab'));
		doc.change(w => {
			expect(() => w.merge(new Position(root, [1]))).toThrow();
		});
	});

	it("createPositionAt('before'/'after') rejects non-Node targets", () => {
		const doc = new Document();
		const root = doc.createRoot();
		doc.change(w => {
			expect(() => w.createPositionAt(root, 'before')).toThrow();
		});
	});
});
