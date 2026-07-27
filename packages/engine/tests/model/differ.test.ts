// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';
import type { EmitterEventInfo } from '@editor-clone/utils';
import { Document } from '../../src/model/document.js';
import { Element } from '../../src/model/element.js';
import { Text } from '../../src/model/text.js';
import { Position } from '../../src/model/position.js';
import { Range } from '../../src/model/range.js';
import type { Operation } from '../../src/model/operation/operation.js';
import { InsertOperation } from '../../src/model/operation/insertoperation.js';
import { RemoveOperation } from '../../src/model/operation/removeoperation.js';
import { Differ } from '../../src/model/differ.js';
import type { DiffItem, DiffItemInsert, DiffItemRemove, DiffItemAttribute } from '../../src/model/differ.js';

function makeDocWithContent(): Document {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	root._insertChild(0, [
		new Element('p', undefined, [new Text('hello')]),
		new Element('p', undefined, [new Text('world')]),
		new Element('div'),
	]);
	return doc;
}

function collect(doc: Document): { changes: DiffItem[]; payloads: { changes: DiffItem[]; operations: Operation[] }[] } {
	const changes: DiffItem[] = [];
	const payloads: { changes: DiffItem[]; operations: Operation[] }[] = [];
	doc.on('change:data', (_info: EmitterEventInfo, p: { changes: DiffItem[]; operations: Operation[] }) => {
		payloads.push(p);
		changes.push(...p.changes);
	});
	return { changes, payloads };
}

// =============================================================================
// Integrate through Document.change() to test differ end-to-end
// =============================================================================

describe('Differ via Document.change', () => {
	test('single insert produces one insert DiffItem', () => {
		const doc = makeDocWithContent();
		const root = doc.getRoot()!;
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.insertElement('h1', root, 0);
		});

		expect(diffs).toHaveLength(1);
		expect(diffs[0]!.type).toBe('insert');
		expect((diffs[0] as DiffItemInsert).name).toBe('h1');
	});

	test('single remove produces one remove DiffItem', () => {
		const doc = makeDocWithContent();
		const root = doc.getRoot()!;
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const r = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1));
			w.remove(r);
		});

		expect(diffs).toHaveLength(1);
		expect(diffs[0]!.type).toBe('remove');
		expect((diffs[0] as DiffItemRemove).length).toBe(1);
		expect((diffs[0] as DiffItemRemove).name).toBe('p');
	});

	test('text replace (remove Text + insert Text at same offset) emits remove and insert', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('paragraph', undefined, [new Text('Hello world.')])]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const para = root.getChild(0) as Element;
			const text = para.getChild(0) as Text;
			w.remove(text);
			w.insertText('Hi', {}, para, 0);
		});

		const types = diffs.map(d => d.type);
		expect(types).toContain('remove');
		expect(types).toContain('insert');
		expect(diffs).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'remove', name: '$text' })]));
	});

	test('same-length text replace still emits remove and insert (not cancelled)', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('paragraph', undefined, [new Text('abcde')])]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const para = root.getChild(0) as Element;
			const text = para.getChild(0) as Text;
			w.remove(text);
			w.insertText('vwxyz', {}, para, 0);
		});

		expect(diffs.length).toBeGreaterThan(0);
		expect(diffs.map(d => d.type)).toContain('remove');
		expect(diffs.map(d => d.type)).toContain('insert');
	});

	test('same-width structural replace emits remove and insert to refresh view bindings', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [
			new Element('paragraph', undefined, [new Text('before')]),
			new Element('paragraph', undefined, [new Text('after')]),
		]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const first = root.getChild(0) as Element;
			w.remove(first);
			const replacement = w.insertElement('paragraph', root, 0);
			w.appendText('clean slate', replacement);
		});

		expect(diffs).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ type: 'remove', length: 1 }),
				expect.objectContaining({ type: 'insert', name: 'paragraph', length: 1 }),
			]),
		);
	});

	test('row 14119 / reference-editor#15800: rename diff items expose action and before metadata instead of element references', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('paragraph', { level: 2 }, [new Text('Title')])]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.rename(root.getChild(0) as Element, 'headingFancy');
		});

		const remove = diffs.find((diff): diff is DiffItemRemove => diff.type === 'remove')!;
		const insert = diffs.find((diff): diff is DiffItemInsert => diff.type === 'insert')!;
		expect(remove.action).toBe('rename');
		expect(insert.action).toBe('rename');
		expect(insert.name).toBe('headingFancy');
		expect(insert.before).toEqual({ name: 'paragraph' });
		expect(Object.keys(insert)).not.toContain('element');
		expect(Object.keys(remove)).not.toContain('element');
	});

	test('split at block end emits an insert diff for the new sibling block', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('paragraph', undefined, [new Text('abc')])]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const paragraph = root.getChild(0) as Element;
			w.split(Position.fromParentAndOffset(paragraph, paragraph.maxOffset));
		});

		expect(root.childCount).toBe(2);
		expect(diffs).toEqual(
			expect.arrayContaining([expect.objectContaining({ type: 'insert', name: 'paragraph', length: 1 })]),
		);
	});

	test('insert then remove same position with EQUAL widths → cancel → no DiffItems', () => {
		const doc = makeDocWithContent();
		const root = doc.getRoot()!;
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.insertElement('h1', root, 0);
			const r = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1));
			w.remove(r);
		});

		expect(diffs).toHaveLength(0);
	});

	test('attribute then opposite attribute on same range → cancel', () => {
		const doc = makeDocWithContent();
		const root = doc.getRoot()!;
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const r = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 3));
			w.setAttribute('lang', 'en', r);
			w.setAttribute('lang', 'fr', r);
		});

		// Last write wins → emits 'fr' → 1 item (not cancelled by an opposite)
		// ReferenceEditor cancel: if oldValue == newValue, emit nothing. Here oldValue for
		// the second op is the first op's newValue (post-execution state).
		// The second op sees oldValue=null → set to 'fr' → 1 diff item.
		expect(diffs).toHaveLength(1);
		expect((diffs[0] as DiffItemAttribute).newValue).toBe('fr');
	});

	test('set then remove attribute on same range → cancel (old == null)', () => {
		const doc = makeDocWithContent();
		const root = doc.getRoot()!;
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const r = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 3));
			w.setAttribute('lang', 'en', r);
			w.removeAttribute('lang', r);
		});

		expect(diffs).toHaveLength(0);
	});

	test('insert then attribute on same range → two separate diff items', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.insertElement('p', root);
			const r = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1));
			w.setAttribute('lang', 'en', r);
		});

		expect(diffs).toHaveLength(2);
		expect(diffs[0]!.type).toBe('insert');
		expect(diffs[1]!.type).toBe('attribute');
	});

	test('zero-op batch → no change:data event', () => {
		const doc = makeDocWithContent();
		let fired = false;
		doc.on('change:data', () => {
			fired = true;
		});
		doc.change(() => {
			// empty callback
		});
		expect(fired).toBe(false);
	});

	test('all-cancel batch → change:data fires with empty changes, non-empty operations', () => {
		const doc = makeDocWithContent();
		const root = doc.getRoot()!;
		const { payloads } = collect(doc);

		doc.change(w => {
			w.insertElement('h1', root, 0);
			const r = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1));
			w.remove(r);
		});

		expect(payloads).toHaveLength(1);
		expect(payloads[0]!.changes).toHaveLength(0);
		expect(payloads[0]!.operations).toHaveLength(2);
	});
});

// =============================================================================
// Audit regression tests (B1, M1, M2, M4)
// =============================================================================

describe('Differ — B1 width-aware insert/remove cancel', () => {
	test('multi-node insert + smaller remove → residual insert is emitted', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('original')]);
		const { changes: diffs } = collect(doc);

		// Bypass Writer convenience to push a single multi-node InsertOperation.
		doc.change(_w => {
			const ins = new InsertOperation(
				doc.version,
				Position.fromParentAndOffset(root, 0),
				[new Element('A'), new Element('B')],
				false,
			);
			ins._execute();
			doc._batch.push(ins);
			doc._incrementVersion();

			const rm = new RemoveOperation(
				doc.version,
				Position.fromParentAndOffset(root, 0),
				1,
				Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset),
			);
			rm._execute();
			doc._batch.push(rm);
			doc._incrementVersion();
		});

		// Final root: [B, original]. Diff must describe at least one insert.
		expect(root.childCount).toBe(2);
		const inserts = diffs.filter(d => d.type === 'insert') as DiffItemInsert[];
		expect(inserts).toHaveLength(1);
		expect(inserts[0]!.name).toBe('B');
		expect(inserts[0]!.length).toBe(1);
	});

	test('multi-node insert + larger remove → residual remove is emitted', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('keep1'), new Element('keep2')]);
		const { changes: diffs } = collect(doc);

		doc.change(_w => {
			const ins = new InsertOperation(
				doc.version,
				Position.fromParentAndOffset(root, 0),
				[new Element('A')],
				false,
			);
			ins._execute();
			doc._batch.push(ins);
			doc._incrementVersion();

			const rm = new RemoveOperation(
				doc.version,
				Position.fromParentAndOffset(root, 0),
				2,
				Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset),
			);
			rm._execute();
			doc._batch.push(rm);
			doc._incrementVersion();
		});

		// Started [keep1, keep2]; ins → [A, keep1, keep2]; rm 2 → [keep2].
		// Insert A cancels, residual remove of 1 unit remains (keep1 gone).
		expect(root.childCount).toBe(1);
		const removes = diffs.filter(d => d.type === 'remove') as DiffItemRemove[];
		expect(removes).toHaveLength(1);
		expect(removes[0]!.length).toBe(1);
	});

	test('equal-width cancel still works', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.insertElement('x', root, 0);
			const r = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1));
			w.remove(r);
		});

		expect(diffs).toHaveLength(0);
	});
});

describe('Differ — M1 document-order emit', () => {
	test('inserts at offsets [5, 1, 3] are emitted in ascending order', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		for (let i = 0; i < 10; i++) root._insertChild(i, [new Element('p')]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.insertElement('x', root, 5);
			w.insertElement('y', root, 1);
			w.insertElement('z', root, 3);
		});

		const offsets = diffs.map(d => (d as DiffItemInsert).position.offset);
		expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
	});

	test('mix of insert and attribute emits in document order', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		for (let i = 0; i < 5; i++) root._insertChild(i, [new Element('p')]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.insertElement('x', root, 4);
			w.setAttribute(
				'lang',
				'en',
				new Range(Position.fromParentAndOffset(root, 1), Position.fromParentAndOffset(root, 2)),
			);
			w.insertElement('y', root, 0);
		});

		const offsets = diffs.map(d => {
			if (d.type === 'insert' || d.type === 'remove') return d.position.offset;
			if (d.type === 'attribute') return d.range.start.offset;
			return -1;
		});
		expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
	});
});

describe('Differ — M2 move target name resolution', () => {
	test('moving a "paragraph" reports name="paragraph" at target, not parent name', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('paragraph'), new Element('image')]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const src = new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1));
			w.move(src, Position.fromParentAndOffset(root, 2));
		});

		const inserts = diffs.filter(d => d.type === 'insert') as DiffItemInsert[];
		expect(inserts).toHaveLength(1);
		expect(inserts[0]!.name).toBe('paragraph');
	});
});

describe('Differ — M4 adjacent attribute coalescing', () => {
	test('adjacent same-key same-newValue ranges merge into one diff', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		for (let i = 0; i < 4; i++) root._insertChild(i, [new Element('p')]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.setAttribute(
				'lang',
				'en',
				new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 2)),
			);
			w.setAttribute(
				'lang',
				'en',
				new Range(Position.fromParentAndOffset(root, 2), Position.fromParentAndOffset(root, 4)),
			);
		});

		const attrs = diffs.filter(d => d.type === 'attribute') as DiffItemAttribute[];
		expect(attrs).toHaveLength(1);
		expect(attrs[0]!.range.start.offset).toBe(0);
		expect(attrs[0]!.range.end.offset).toBe(4);
	});

	test('adjacent ranges in reverse order also merge', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		for (let i = 0; i < 4; i++) root._insertChild(i, [new Element('p')]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.setAttribute(
				'lang',
				'en',
				new Range(Position.fromParentAndOffset(root, 2), Position.fromParentAndOffset(root, 4)),
			);
			w.setAttribute(
				'lang',
				'en',
				new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 2)),
			);
		});

		const attrs = diffs.filter(d => d.type === 'attribute') as DiffItemAttribute[];
		expect(attrs).toHaveLength(1);
		expect(attrs[0]!.range.start.offset).toBe(0);
		expect(attrs[0]!.range.end.offset).toBe(4);
	});

	test('row 12591 / reference-editor#13372: setting multiple attributes over mixed inline runs does not emit per-character diffs', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const paragraph = new Element('paragraph', undefined, [
			new Text('Italics can be used for foreign words like the Greek '),
			new Text('týpos', { italic: true }),
			new Text(' — reflection, form and '),
			new Text('gráphō', { italic: true }),
			new Text(' — I am writing.'),
		]);
		root._insertChild(0, [paragraph]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			const range = new Range(
				Position.fromParentAndOffset(paragraph, 0),
				Position.fromParentAndOffset(paragraph, paragraph.maxOffset),
			);
			w.setAttribute('bold', true, range);
			w.setAttribute('italic', true, range);
		});

		const attrs = diffs.filter(d => d.type === 'attribute') as DiffItemAttribute[];
		expect(attrs.length).toBeLessThanOrEqual(4);
		expect(attrs.every(diff => diff.range.end.offset - diff.range.start.offset > 1)).toBe(true);
	});
});

describe('Differ — edge cases', () => {
	test('insert of text node + remove width 3 → mid-text cancel declined, both emitted', () => {
		// Differ-only test: feed ops directly to Differ without executing
		// (RemoveOperation._execute currently rejects partial-text removes).
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const differ = new Differ();
		const ins = new InsertOperation(0, Position.fromParentAndOffset(root, 0), [new Text('hello')], false);
		const rm = new RemoveOperation(
			1,
			Position.fromParentAndOffset(root, 0),
			3,
			Position.fromParentAndOffset(doc.graveyard, 0),
		);
		const result = differ.diff([ins, rm]);
		// Mid-text boundary → cancel declined → both items survive.
		expect(result.some(d => d.type === 'insert')).toBe(true);
		expect(result.some(d => d.type === 'remove')).toBe(true);
	});

	test('marker DiffItem is emitted', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('p')]);
		const { changes: diffs } = collect(doc);

		doc.change(w => {
			w.addMarker('user:bob', {
				range: new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1)),
				usingOperation: true,
				affectsData: false,
			});
		});

		const markers = diffs.filter(d => d.type === 'marker');
		expect(markers).toHaveLength(1);
	});
});
