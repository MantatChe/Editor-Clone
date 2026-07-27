// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import {
	Document,
	DocumentFragment,
	Element,
	Position,
	Range,
	Selection,
	Text,
	Writer,
} from '../../src/model/index.js';

describe('Document', () => {
	it('createRoot/getRoot/getRootNames manage named roots and reject duplicates', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		expect(doc.getRoot('main')).toBe(root);
		expect(doc.getRootNames()).toEqual(['main']);
		expect(() => doc.createRoot('$root', 'main')).toThrow();
		expect(doc.getRoot('missing')).toBeNull();
		expect(doc.graveyard.rootName).toBe('$graveyard');
	});

	it('row 13091 / reference-editor#14234: getRoots returns public roots in root-name order', () => {
		const doc = new Document();
		const main = doc.createRoot('$root', 'main');
		const header = doc.createRoot('$root', 'header');
		const footer = doc.createRoot('$root', 'footer');

		expect(doc.getRootNames()).toEqual(['main', 'header', 'footer']);
		expect(doc.getRoots()).toEqual([main, header, footer]);
		expect(doc.getRoots()).not.toContain(doc.graveyard);
	});

	it('change() increments version per-operation, returns the callback result, and is re-entrant', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const result = doc.change(writer => {
			doc.change(() => 'inner');
			writer.append(new Element('x'), root);
			return writer.createElement('y');
		});
		expect(result).toBeInstanceOf(Element);
		expect(doc.version).toBe(1);
	});

	it('post-fixers run until convergence and respect a 50-pass safety limit', () => {
		const doc = new Document();
		const root = doc.createRoot();
		let calls = 0;
		doc.registerPostFixer(() => {
			calls += 1;
			return calls < 3; // converges in 3 passes
		});
		doc.change(w => w.append(new Element('x'), root));
		expect(calls).toBe(3);

		const runaway = new Document();
		runaway.createRoot();
		runaway.registerPostFixer(() => true);
		expect(() => runaway.change(() => undefined)).toThrow();
	});

	it('enqueueChange defers to a fresh batch and runs synchronously after the outer batch', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const order: string[] = [];
		doc.change(w => {
			order.push('outer');
			doc.enqueueChange(w2 => {
				order.push('queued');
				w2.append(new Element('y'), root);
			});
			w.append(new Element('x'), root);
		});
		expect(order).toEqual(['outer', 'queued']);
		// Two batches, each with one append → version = 2.
		expect(doc.version).toBe(2);
	});

	it('row 12213 / reference-editor#12809: insertObject places selection after an inline object inserted inside text', () => {
		const doc = new Document();
		const root = doc.createRoot();
		doc.schema.register('paragraph', { inheritAllFrom: '$block' });
		doc.schema.register('inlineWidget', { inheritAllFrom: '$inlineObject' });
		const paragraph = new Element('paragraph', undefined, [new Text('ab')]);
		root._insertChild(0, paragraph);
		doc.change(writer => writer.setSelection(Position.fromParentAndOffset(paragraph, 1)));

		const widget = new Element('inlineWidget');
		expect(() => doc.insertObject(widget, null, null, { setSelection: 'after' })).not.toThrow();

		expect(
			[...paragraph.getChildren()].map(child => (child instanceof Text ? child.data : (child as Element).name)),
		).toEqual(['a', 'inlineWidget', 'b']);
		expect(doc.selection.isCollapsed).toBe(true);
		expect(doc.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(doc.selection.getFirstPosition()?.offset).toBe(2);
	});

	it('Writer used outside of change() throws', () => {
		const doc = new Document();
		const root = doc.createRoot();
		let writer!: Writer;
		doc.change(w => {
			writer = w;
		});
		expect(() => writer.remove(root)).toThrow();
	});

	it('toJSON dumps version + roots without crashing', () => {
		const doc = new Document();
		const root = doc.createRoot();
		root._insertChild(0, new Element('p', undefined, [new Text('hi')]));
		const json = doc.toJSON() as { version: number; roots: Record<string, unknown> };
		expect(json.version).toBe(0);
		expect(json.roots).toHaveProperty('main');
		expect(json.roots).toHaveProperty('$graveyard');
	});

	it('fires change after each top-level batch', () => {
		const doc = new Document();
		const fn = vi.fn();
		doc.on('change', fn);
		doc.change(() => undefined);
		expect(fn).toHaveBeenCalledTimes(1);
	});

	it('row 12116 / reference-editor#12673: word-unit modifySelection ignores inline attribute boundaries', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const paragraph = new Element('paragraph', undefined, [
			new Text('ABC '),
			new Text('foo', { bold: true }),
			new Text('bar', { bold: true, italic: true }),
			new Text('baz', { bold: true }),
			new Text(' DEF'),
		]);
		root._insertChild(0, paragraph);
		const insideWord = Position.fromParentAndOffset(paragraph, 'ABC foob'.length);
		const backward = new Selection();
		const forward = new Selection();
		backward.setTo(insideWord);
		forward.setTo(insideWord);

		doc.modifySelection(backward, { direction: 'backward', unit: 'word' });
		doc.modifySelection(forward, { direction: 'forward', unit: 'word' });

		expect(backward.getFirstRange()?.start.offset).toBe('ABC '.length);
		expect(forward.getFirstRange()?.end.offset).toBe('ABC foobarbaz'.length);
	});

	it('row 19235 / slate#5255: plus signs delimit word-unit movement', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const paragraph = new Element('paragraph', undefined, [new Text('+sum')]);
		root._insertChild(0, paragraph);
		const insideWord = Position.fromParentAndOffset(paragraph, 4);
		const backward = new Selection();
		const forward = new Selection();
		backward.setTo(insideWord);
		forward.setTo(Position.fromParentAndOffset(paragraph, 0));

		doc.modifySelection(backward, { direction: 'backward', unit: 'word' });
		doc.modifySelection(forward, { direction: 'forward', unit: 'word' });

		expect(backward.getFirstRange()?.start.offset).toBe(1);
		expect(forward.getFirstRange()?.end.offset).toBe(4);
	});

	it('row 19465 / slate#5874: inserting an attached node twice is rejected', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const paragraph = new Element('paragraph', undefined, [new Text('cached')]);
		doc.change(writer => writer.insert(paragraph, root, 0));

		expect(() => doc.change(writer => writer.insert(paragraph, root, 1))).toThrow(/already has a parent/);
		expect(root.childCount).toBe(1);
		expect(root.getChild(0)).toBe(paragraph);
	});

	it('row 19805 / quill#358: removing a missing attribute preserves existing attributes', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const paragraph = new Element('paragraph', undefined, [new Text('item', { bullet: true })]);
		root._insertChild(0, paragraph);
		const text = paragraph.getChild(0) as Text;

		doc.change(writer => writer.removeAttribute('list', text));

		expect(text.getAttribute('bullet')).toBe(true);
		expect(text.hasAttribute('list')).toBe(false);
	});
});

describe('Writer', () => {
	function newDoc() {
		const doc = new Document();
		const root = doc.createRoot();
		return { doc, root };
	}

	it('createElement / createText / cloneElement preserve attributes and structure', () => {
		const { doc } = newDoc();
		doc.change(w => {
			const e = w.createElement('h1', { lang: 'en' });
			const t = w.createText('hello', { bold: true });
			expect(e.getAttribute('lang')).toBe('en');
			expect(t.getAttribute('bold')).toBe(true);

			const tree = w.createElement('p');
			tree._insertChild(0, w.createText('abc'));
			tree._insertChild(1, w.createElement('span'));
			const shallow = w.cloneElement(tree, false);
			expect(shallow.childCount).toBe(0);
			const deep = w.cloneElement(tree, true);
			expect(deep.childCount).toBe(2);
		});
	});

	it('insert / insertElement / insertText / append / appendText all wire parents correctly', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			w.appendText('seed', root);
			const para = w.insertElement('p', root, 'end');
			w.insertText('hi', para, 'end');
			w.append(w.createText('!'), para);
			const moreAttrs = w.insertElement('span', { class: 'x' }, para, 'end');
			expect(moreAttrs.getAttribute('class')).toBe('x');
			const textAttrs = w.insertText('z', { bold: true }, para, 'end');
			expect(textAttrs.getAttribute('bold')).toBe(true);
		});
	});

	it('row 11957 / reference-editor#12467: inserting a document fragment preserves its markers', () => {
		const { doc, root } = newDoc();
		doc.schema.register('paragraph', { inheritAllFrom: '$block' });
		doc.change(w => {
			const paragraph = w.createElement('paragraph');
			paragraph._insertChild(0, w.createText('hello'));
			const fragment = new DocumentFragment([paragraph]);
			fragment.markers.set(
				'comment:fragment',
				new Range(Position.fromParentAndOffset(paragraph, 1), Position.fromParentAndOffset(paragraph, 4)),
			);

			w.insert(fragment, root, 0);
		});

		const inserted = root.getChild(0) as Element;
		const marker = doc.markers.get('comment:fragment');
		expect(marker).toBeDefined();
		expect(marker?.getRange().start.parent).toBe(inserted);
		expect(marker?.getRange().start.offset).toBe(1);
		expect(marker?.getRange().end.parent).toBe(inserted);
		expect(marker?.getRange().end.offset).toBe(4);
	});

	it('row 7681 / reference-editor#6263: inserting a nested paragraph into a custom limit element does not throw', () => {
		const { doc, root } = newDoc();
		doc.schema.register('caption', {
			allowIn: ['$root'],
			allowContentOf: ['$block', '$text'],
			isLimit: true,
		});
		doc.schema.register('paragraph', { inheritAllFrom: '$block' });
		doc.schema.extend('paragraph', { allowIn: 'caption' });

		expect(() => {
			doc.change(writer => {
				const caption = writer.createElement('caption');
				writer.insert(caption, root, 0);
				writer.insertElement('paragraph', caption);
			});
		}).not.toThrow();
		expect((root.getChild(0) as Element).name).toBe('caption');
		expect(((root.getChild(0) as Element).getChild(0) as Element).name).toBe('paragraph');
	});

	it('insert from a DocumentFragment transfers all children at once', () => {
		const { doc, root } = newDoc();
		const frag = new DocumentFragment([new Element('p'), new Element('p')]);
		doc.change(w => w.insert(frag, root, 'end'));
		expect(root.childCount).toBe(2);
		expect(frag.childCount).toBe(0);
	});

	it('setAttribute on a partial text range splits siblings before applying', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const para = w.insertElement('p', root, 'end');
			w.insertText('hello world', para);
			w.setAttribute('bold', true, w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
			const texts = [...para.getChildren()].filter(c => c instanceof Text) as Text[];
			expect(
				texts
					.filter(t => t.hasAttribute('bold'))
					.map(t => t.data)
					.join(''),
			).toBe('hello');
			expect(
				texts
					.filter(t => !t.hasAttribute('bold'))
					.map(t => t.data)
					.join(''),
			).toBe(' world');
		});
	});

	it('remove sends nodes to graveyard for Node and Range arguments', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const a = w.insertElement('p', root, 'end');
			w.insertText('aa', a);
			w.insertText('bb', a, 'end');
			const range = Range.createIn(a);
			w.remove(range);
			expect(a.childCount).toBe(0);
			expect(doc.graveyard.childCount).toBeGreaterThanOrEqual(1);
		});
		doc.change(w => {
			const orphan = w.insertElement('span', root, 'end');
			w.remove(orphan);
			expect(orphan.parent).toBe(doc.graveyard);
		});
	});

	it('row 10699 / reference-editor#10711 protects the graveyard root from manual writer changes', () => {
		const { doc, root } = newDoc();
		doc.change(writer => {
			const paragraph = writer.insertElement('p', root, 'end');
			writer.insertText('hello', paragraph);
			writer.remove(paragraph);
			const graveyardNode = doc.graveyard.getChild(0) as Element;

			expect(() => writer.insertText('manual', doc.graveyard, 'end')).toThrow(/graveyard root is protected/);
			expect(() => writer.setAttribute('data-test', true, graveyardNode)).toThrow(/graveyard root is protected/);
			expect(() => writer.remove(graveyardNode)).toThrow(/graveyard root is protected/);
		});
	});

	it('move relocates nodes from a range to a target position', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const src = w.insertElement('p', root, 'end');
			w.insertText('aaa', src, 'end');
			const dst = w.insertElement('p', root, 'end');
			const range = Range.createIn(src);
			w.move(range, Position.fromParentAndOffset(dst, 0));
			expect(src.childCount).toBe(0);
			expect(dst.childCount).toBe(1);
		});
	});

	it('rename swaps the element name while preserving children & attributes', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const old = w.insertElement('h1', { lang: 'en' }, root, 'end');
			w.insertText('title', old, 'end');
			const renamed = w.rename(old, 'h2');
			expect(renamed.name).toBe('h2');
			expect(renamed.getAttribute('lang')).toBe('en');
			expect(renamed.childCount).toBe(1);
		});
	});

	it('setAttribute / removeAttribute / clearAttributes accept Node or Range', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			const t = w.insertText('hi', p, 'end');
			w.setAttribute('bold', true, t);
			expect(t.getAttribute('bold')).toBe(true);
			const range = Range.createIn(p);
			w.setAttribute('italic', true, range);
			expect(t.getAttribute('italic')).toBe(true);
			w.removeAttribute('bold', t);
			expect(t.hasAttribute('bold')).toBe(false);
			w.clearAttributes(t);
			expect(t.hasAttribute('italic')).toBe(false);
		});
	});

	it('split divides an element at a position; merge re-joins siblings', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			w.insertText('abcdef', p, 'end');
			const splitPos = Position.fromParentAndOffset(p, 3);
			const result = w.split(splitPos);
			expect(result.position).toBeInstanceOf(Position);
			expect(root.childCount).toBe(2);
			w.merge(Position.fromParentAndOffset(root, 1));
			expect(root.childCount).toBe(1);
		});
	});

	it('split inside a text node keeps text before the caret in the left element', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			w.insertText('abcdef', p, 'end');

			w.split(Position.fromParentAndOffset(p, 3));

			const left = root.getChild(0) as Element;
			const right = root.getChild(1) as Element;
			expect((left.getChild(0) as Text).data).toBe('abc');
			expect((right.getChild(0) as Text).data).toBe('def');
		});
	});

	it('positions and ranges factories', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			expect(w.createPositionBefore(p).path).toEqual([0]);
			expect(w.createPositionAfter(p).path).toEqual([1]);
			expect(w.createPositionAt(p, 0).offset).toBe(0);
			expect(w.createRange(w.createPositionAt(p, 0)).isCollapsed).toBe(true);
			expect(w.createRangeIn(p).start.isAtStart).toBe(true);
			expect(w.createRangeOn(p).start.path).toEqual([0]);
		});
	});

	it('selection writer helpers proxy through to Document.selection', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			w.insertText('xy', p, 'end');
			w.setSelection(w.createRangeIn(p));
			expect(doc.selection.rangeCount).toBe(1);
			w.setSelectionFocus(Position.fromParentAndOffset(p, 1));
			w.setSelectionAttribute('bold', true);
			expect(doc.selection.getAttribute('bold')).toBe(true);
			w.removeSelectionAttribute('bold');
			const tok = w.overrideSelectionGravity();
			w.restoreSelectionGravity(tok);
		});
	});

	it('setSelection accepts element plus offset shorthand', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			w.insertText('xy', p, 'end');

			w.setSelection(p, 0);
			expect(doc.selection.focus?.parent).toBe(p);
			expect(doc.selection.focus?.offset).toBe(0);

			w.setSelection(p, 'end');
			expect(doc.selection.focus?.parent).toBe(p);
			expect(doc.selection.focus?.offset).toBe(2);
		});
	});

	it('remove handles full element-boundary ranges without stale nested positions', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			for (let i = 0; i < 1000; i++) {
				const p = w.insertElement('p', root, 'end');
				w.insertText(`Paragraph-${i}`, p, 'end');
			}

			const first = root.getChild(100) as Element;
			const last = root.getChild(900) as Element;
			w.remove(w.createRange(w.createPositionAt(first, 0), w.createPositionAt(last, 'end')));

			expect(root.childCount).toBe(199);
			expect((root.getChild(99) as Element).getChild(0)).toBeInstanceOf(Text);
			expect(((root.getChild(99) as Element).getChild(0) as Text).data).toBe('Paragraph-99');
			expect(((root.getChild(100) as Element).getChild(0) as Text).data).toBe('Paragraph-901');
		});
	});

	it('addMarker / updateMarker / removeMarker', () => {
		const { doc, root } = newDoc();
		doc.change(w => {
			const p = w.insertElement('p', root, 'end');
			w.insertText('xy', p, 'end');
			const range = w.createRangeIn(p);
			const m = w.addMarker('m', { range, usingOperation: true, affectsData: true });
			expect(doc.markers.get('m')).toBe(m);
			expect(() => w.addMarker('m', { range, usingOperation: true })).toThrow();
			w.updateMarker('m', { range, affectsData: false });
			expect(doc.markers.get('m')!.affectsData).toBe(false);
			w.removeMarker(m);
			expect(doc.markers.has('m')).toBe(false);
		});
	});
});
