// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyEditing, FontSizeEditing } from '@editor-clone/font';
import { List } from '../../list/src/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { LinkEditing } from '../../link/src/index.js';
import {
	BoldEditing,
	CodeEditing,
	ColorEditing,
	HighlightEditing,
	ItalicEditing,
	ParagraphEditing,
	RemoveFormatEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	TestEditor,
	UnderlineEditing,
} from './_helpers.js';

const ALL_FORMATTING_EDITING = [
	ParagraphEditing,
	BoldEditing,
	ItalicEditing,
	UnderlineEditing,
	StrikethroughEditing,
	CodeEditing,
	SubscriptEditing,
	SuperscriptEditing,
	FontFamilyEditing,
	FontSizeEditing,
	ColorEditing,
	HighlightEditing,
	RemoveFormatEditing,
];

describe('RemoveFormatEditing', () => {
	it('registers formatting attributes on the schema', async () => {
		const editor = await TestEditor.create({}, ALL_FORMATTING_EDITING);
		expect(editor.model.schema.getFormattingAttributes()).toEqual([
			'bold',
			'italic',
			'underline',
			'strikethrough',
			'code',
			'subscript',
			'superscript',
			'fontFamily',
			'fontSize',
			'fontColor',
			'fontBackgroundColor',
			'highlight',
		]);
		await editor.destroy();
	});

	it('removes all registered inline formatting attributes from a selected range', async () => {
		const editor = await TestEditor.create({}, ALL_FORMATTING_EDITING);
		editor.setData(
			'<p><mark class="ck-highlight-marker-pink" style="background-color: #f8bbd0"><span style="background-color: #ffccff"><span style="color: #ff0000"><span style="font-size: 28px"><span style="font-family: Courier New, monospace"><s><u><em><strong>Hello</strong></em></u></s></span></span></span></span></mark> <code>x</code></p>',
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(true);
		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p>Hello x</p>');
		await editor.destroy();
	});

	it('row 15327 / reference-editor#18036: strips class and style formatting preserved by GHS spans', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'span', attributes: ['data-id'], classes: true, styles: true }],
				},
			},
			[ParagraphEditing, GeneralHtmlSupport, RemoveFormatEditing],
		);
		editor.setData(
			'<p><span class="react-doc" style="color:red" data-id="kept">Hello</span> <span style="font-weight:700">world</span></p>',
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(true);
		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const data = editor.getData();
		expect(data).toContain('data-id="kept"');
		expect(data).toContain('Hello');
		expect(data).toContain('world');
		expect(data).not.toContain('class="react-doc"');
		expect(data).not.toContain('style=');
		await editor.destroy();
	});

	it('preserves non-formatting attributes while stripping formatting attributes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, RemoveFormatEditing]);
		editor.model.schema.extend('$text', { allowAttributes: 'linkHref' });
		editor.setData('<p><strong>link</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => {
			writer.setAttribute('linkHref', 'https://example.test', model.Range.createOn(text));
			writer.setSelection(writer.createRangeOn(text));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const remaining = paragraph.getChild(0) as model.Text;
		expect(remaining.hasAttribute('bold')).toBe(false);
		expect(remaining.getAttribute('linkHref')).toBe('https://example.test');
		expect(editor.getData()).toBe('<p>link</p>');
		await editor.destroy();
	});

	it('row 13806 / reference-editor#15318: removes class and style formatting applied to links without unlinking', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'a', attributes: true, classes: true, styles: true }],
				},
			},
			[ParagraphEditing, LinkEditing, GeneralHtmlSupport, RemoveFormatEditing],
		);
		editor.setData('<p><a href="/docs" class="cta" style="color:red" data-id="42">Docs</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(true);
		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const data = editor.getData();
		expect(data).toContain('<a href="/docs"');
		expect(data).toContain('data-id="42"');
		expect(data).toContain('>Docs</a>');
		expect(data).not.toContain('class="cta"');
		expect(data).not.toContain('style=');
		await editor.destroy();
	});

	it('row 15353 / reference-editor#18089: removes empty GHS spans after stripping their formatting classes', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'span', classes: true }],
				},
			},
			[ParagraphEditing, GeneralHtmlSupport, RemoveFormatEditing],
		);
		editor.setData('<p>Hello from reference rich-text editor! <span class="test"></span> here test</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(() => editor.execute('removeFormat')).not.toThrow();
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p>Hello from reference rich-text editor!  here test</p>');
		await editor.destroy();
	});

	it('row 11160 / reference-editor#11348: removing formatting inside a list item does not throw', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, List, BoldEditing, RemoveFormatEditing]);
		editor.setData('<ul><li><strong>List text</strong></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeIn(item)));

		expect(() => editor.execute('removeFormat')).not.toThrow();
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<ul><li>List text</li></ul>');
		await editor.destroy();
	});

	it('only removes formatting inside the selected substring', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing, RemoveFormatEditing]);
		editor.setData('<p><em><strong>hello</strong></em></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, 4)),
			);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><em><strong>h</strong></em>ell<em><strong>o</strong></em></p>');
		await editor.destroy();
	});

	it('is disabled for collapsed selections and unformatted selected text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, RemoveFormatEditing]);
		editor.setData('<p>hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(false);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('removes stored selection formatting attributes from an empty block (#19851)', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing, RemoveFormatEditing]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			writer.setSelectionAttribute('bold', true);
			writer.setSelectionAttribute('italic', true);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(true);
		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect([...editor.model.selection.getAttributes()]).toEqual([]);
		await editor.destroy();
	});

	it('clears the active typing format at a collapsed caret', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, RemoveFormatEditing]);
		editor.setData('<p><strong>hello</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			writer.setSelectionAttribute('bold', true);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('bold')).toBe(true);
		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(true);
		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('bold')).toBeUndefined();
		await editor.destroy();
	});
});
