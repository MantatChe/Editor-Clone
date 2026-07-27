// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { insertTextAtSelection } from '@editor-clone/typing';
import { BoldEditing } from '../../basic-styles/dist/index.js';
import { FontSizeEditing } from '../../font/dist/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/dist/index.js';
import { ImageCaption } from '../../image-caption/dist/index.js';
import { List } from '../../list/dist/index.js';
import {
	PLACEHOLDER_CLASS,
	PLACEHOLDER_EMPTY_ATTRIBUTE,
	PLACEHOLDER_VIEW_ATTRIBUTE,
	Placeholder,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function firstBlock(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function viewBlock(editor: TestEditor, block = firstBlock(editor)) {
	return editor.editing.mapper.toViewElement(block)!;
}

describe('PlaceholderEditing', () => {
	it('adds editing-only placeholder attributes to an empty default paragraph', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const view = viewBlock(editor);

		expect(view.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Type here…');
		expect(view.getAttribute('aria-placeholder')).toBe('Type here…');
		expect(view.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBe('true');
		expect(view.getAttribute('class')?.split(/\s+/)).toContain(PLACEHOLDER_CLASS);
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 11638 / reference-editor#11997: list creation from a custom-attributed empty paragraph clears placeholder after typing', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p data-ttl-uuid="12345-abcd-345"></p>',
				generalHtmlSupport: { allow: [{ name: 'p', attributes: true }] },
				placeholder: 'Type here…',
			},
			[Paragraph, GeneralHtmlSupport, List, Placeholder],
		);
		const paragraph = firstBlock(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('bulletedList');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => insertTextAtSelection(writer, editor.model.selection, 'abc'));

		const viewItem = editor.editing.mapper.toViewElement(item)!;
		expect(editor.getData()).toBe('<ul><li>abc</li></ul>');
		expect(viewItem.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();
		expect(viewItem.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBeUndefined();
		expect(viewItem.getAttribute('class')?.split(/\s+/) ?? []).not.toContain(PLACEHOLDER_CLASS);
		await editor.destroy();
	});

	it('preserves editing-only placeholder attributes across a full editing view re-render', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });

		editor.editing.forceRender();

		const view = viewBlock(editor);
		expect(view.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Type here…');
		expect(view.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBe('true');
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('removes placeholder attributes when the configured block receives content', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });

		editor.model.change(writer => {
			writer.insertText('Hello', {}, firstBlock(editor), 0);
		});

		const view = viewBlock(editor);
		expect(view.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();
		expect(view.getAttribute('aria-placeholder')).toBeUndefined();
		expect(view.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBeUndefined();
		expect(view.getAttribute('class')?.split(/\s+/) ?? []).not.toContain(PLACEHOLDER_CLASS);
		expect(editor.getData()).toBe('<p>Hello</p>');
		await editor.destroy();
	});

	it('row 11905 / reference-editor#12389: hides a caption placeholder during IME composition', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<figure class="image"><img src="/x.png" alt=""><figcaption></figcaption></figure>',
				placeholder: {
					elements: ['imageCaption'],
					elementText: { imageCaption: 'Caption placeholder' },
				},
			},
			[Paragraph, ImageCaption, Placeholder],
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = image.getChild(0) as model.Element;
		const viewCaption = editor.editing.mapper.toViewElement(caption)!;

		expect(viewCaption.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Caption placeholder');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(caption, 0)));
		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(true);

		expect(viewCaption.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();
		expect(viewCaption.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBeUndefined();

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(false);

		expect(viewCaption.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Caption placeholder');
		await editor.destroy();
	});

	it('row 11982 / reference-editor#12498: applying default font size keeps the placeholder visible', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p></p>', placeholder: 'Type the content here!' },
			[Paragraph, FontSizeEditing, Placeholder],
		);
		const paragraph = firstBlock(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('fontSize', { value: '16px' });

		const view = viewBlock(editor, paragraph);
		expect(editor.getData()).toBe('<p></p>');
		expect(view.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Type the content here!');
		expect(view.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBe('true');
		expect(view.getAttribute('class')?.split(/\s+/)).toContain(PLACEHOLDER_CLASS);
		await editor.destroy();
	});

	it('row 14331 / reference-editor#16168: enabling bold on an empty editor keeps the placeholder visible', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p></p>', placeholder: 'Type the content here!' },
			[Paragraph, BoldEditing, Placeholder],
		);
		const paragraph = firstBlock(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('bold');

		const view = viewBlock(editor, paragraph);
		expect(editor.getData()).toBe('<p></p>');
		expect(view.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Type the content here!');
		expect(view.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBe('true');
		expect(view.getAttribute('class')?.split(/\s+/)).toContain(PLACEHOLDER_CLASS);
		await editor.destroy();
	});

	it('updates only changed placeholder candidates in a large document text edit', async () => {
		const editor = await TestEditor.create({
			initialData: Array.from({ length: 150 }, () => '<p></p>').join(''),
		});
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const edited = root.getChild(120) as model.Element;

		editor.model.change(writer => {
			writer.insertText('Hello', {}, edited, 0);
		});

		expect(viewBlock(editor, edited).getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();
		expect(viewBlock(editor, first).getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Type here…');
		await editor.destroy();
	});

	it('refreshes placeholder attributes when content is removed back to empty', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello</p>' });

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(firstBlock(editor)));
		});

		expect(viewBlock(editor).getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Type here…');
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('supports string shorthand without storing placeholder text in data', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>', placeholder: 'Write the document' });

		expect(viewBlock(editor).getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Write the document');
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('supports configured heading placeholders and leaves non-configured empty blocks untouched', async () => {
		const editor = await TestEditor.create({
			initialData: '<h2></h2><p></p>',
			placeholder: {
				text: 'Fallback',
				elements: ['heading2'],
				elementText: { heading2: 'Section title' },
			},
		});
		const root = editor.model.getRoot('main')!;
		const heading = root.getChild(0) as model.Element;
		const paragraph = root.getChild(1) as model.Element;

		expect(viewBlock(editor, heading).getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Section title');
		expect(viewBlock(editor, paragraph).getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();
		expect(editor.getData()).toBe('<h2></h2><p></p>');
		await editor.destroy();
	});

	it('row 9551 / reference-editor#9048: placeholder pseudo-element inherits text alignment', async () => {
		const editor = await TestEditor.create({ initialData: '<h2></h2>' });
		const style = document.getElementById('editor-clone-placeholder-styles');

		expect(style?.textContent).toContain('inset-inline-end: 0');
		expect(style?.textContent).toContain('text-align: inherit');
		await editor.destroy();
	});

	it('can be disabled while the package is loaded', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>', placeholder: false }, [
			Paragraph,
			Placeholder,
		]);

		expect(viewBlock(editor).getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});
});
