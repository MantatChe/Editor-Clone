// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { deleteGraphemeBackward } from '../src/deleteutils.js';
import { insertTextAtSelection } from '../src/insertutils.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';

class HeterogeneousBlockEditing extends Plugin {
	static override readonly pluginName = 'HeterogeneousBlockEditing';

	override init(): void {
		this.editor.model.schema.register('details', {
			allowIn: '$root',
			allowChildren: 'paragraph',
			isBlock: true,
		});
	}
}

describe('Schema invariants under typing edits', () => {
	let domRoot: HTMLDivElement;

	afterEach(() => {
		if (domRoot?.parentNode) domRoot.parentNode.removeChild(domRoot);
	});

	it('backspace at end-of-text leaves a valid selection and does not crash', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abc</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		// Drain every grapheme — should never throw on the now-empty trailing read.
		for (let i = 0; i < 3; i++) {
			editor.model.change(writer => {
				deleteGraphemeBackward(writer, editor.model.selection);
			});
		}

		// Post-fixer guarantees at least one paragraph survives; selection stays inside it.
		const root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(1);
		const block = root.getChild(0) as model.Element;
		expect(block.name).toBe('paragraph');
		expect(block.maxOffset).toBe(0);

		const caret = editor.model.selection.getFirstPosition()!;
		expect(caret.parent).toBe(block);
		expect(caret.offset).toBe(0);

		destroy();
		await editor.destroy();
	});

	it('redirects $root-level insertText into an adjacent paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>hi</p>' });
		const root = editor.model.getRoot('main')!;

		// Force the selection onto `$root` and trigger the insert in the same
		// change() so the post-fixer's selection clamp can't pre-empt the
		// insertTextAtSelection redirect we're trying to verify.
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root, root.maxOffset));
			insertTextAtSelection(writer, editor.model.selection, 'X');
		});

		// No stray Text under $root.
		for (const child of root.getChildren()) {
			expect(child instanceof model.Text).toBe(false);
		}

		// 'X' appended to the existing paragraph.
		expect(root.childCount).toBe(1);
		const paragraph = root.getChild(0) as model.Element;
		const merged = [...paragraph.getChildren()]
			.filter(c => c instanceof model.Text)
			.map(c => (c as model.Text).data)
			.join('');
		expect(merged).toBe('hiX');

		await editor.destroy();
	});

	it('backspace at start of second paragraph merges into the previous one', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>foo</p><p>bar</p>' });
		const root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(2);

		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(second, 0));
		});

		editor.model.change(writer => {
			deleteGraphemeBackward(writer, editor.model.selection);
		});

		expect(root.childCount).toBe(1);
		const merged = root.getChild(0) as model.Element;
		const flat = [...merged.getChildren()]
			.filter(c => c instanceof model.Text)
			.map(c => (c as model.Text).data)
			.join('');
		expect(flat).toBe('foobar');

		// Caret sits at the merge boundary (between "foo" and "bar").
		const caret = editor.model.selection.getFirstPosition()!;
		expect(caret.parent).toBe(merged);
		expect(caret.offset).toBe(3);

		await editor.destroy();
	});

	it('backspace at start of a paragraph after a heterogeneous block does not attempt an invalid merge', async () => {
		const editor = await TypingTestEditor.create({ initialData: '' }, [
			Paragraph,
			Typing,
			HeterogeneousBlockEditing,
		]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			const details = writer.insertElement('details', {}, root, 0);
			const detailsParagraph = writer.insertElement('paragraph', {}, details, 0);
			writer.insertText('details body', {}, detailsParagraph, 0);
			const paragraph = writer.insertElement('paragraph', {}, root, 1);
			writer.insertText('after', {}, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		expect(() => {
			editor.model.change(writer => {
				deleteGraphemeBackward(writer, editor.model.selection);
			});
		}).not.toThrow();

		expect(root.childCount).toBeGreaterThanOrEqual(2);
		expect((root.getChild(0) as model.Element).name).toBe('details');
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');

		await editor.destroy();
	});
});
