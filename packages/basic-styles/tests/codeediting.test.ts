// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Image } from '../../image/src/index.js';
import {
	BoldEditing,
	CodeEditing,
	ItalicEditing,
	ParagraphEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	TestEditor,
	UnderlineEditing,
} from './_helpers.js';

const ALL_INLINE = [
	ParagraphEditing,
	BoldEditing,
	ItalicEditing,
	UnderlineEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	CodeEditing,
] as const;

describe('CodeEditing', () => {
	it('extends schema to allow code on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'code')).toBe(true);
		await editor.destroy();
	});

	it('upcasts <code> to code attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing]);
		editor.setData('<p><code>hi</code></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('code')).toBe(true);
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('row 15213 / reference-editor#17789: word-wrap break-word style does not upcast plain text as code', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing]);
		editor.setData('<p style="word-wrap: break-word">foo bar</p>');

		expect(editor.getData()).toBe('<p>foo bar</p>');
		expect(editor.getData()).not.toContain('<code>');
		await editor.destroy();
	});

	it('row 13989 / reference-editor#15608: images inside code are escaped as literal HTML text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, Image]);
		editor.setData(
			'<p><code><img src="trail-blazers-vs-spurs-highlight-image.jpg" alt="Trail Blazers vs Spurs Highlights"></code></p>',
		);

		expect(editor.getData()).toBe(
			'<p><code>&lt;img src="trail-blazers-vs-spurs-highlight-image.jpg" alt="Trail Blazers vs Spurs Highlights"&gt;</code></p>',
		);
		await editor.destroy();
	});

	it('downcasts code attribute to <code>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing]);
		editor.setData('<p><code>x</code></p>');
		expect(editor.getData()).toBe('<p><code>x</code></p>');
		await editor.destroy();
	});

	it('command toggles code on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const codeHello = [...paragraph.getChildren()].find(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('code') && c.data === 'hello',
		);
		expect(codeHello).toBeDefined();
		expect(editor.getData()).toContain('<code>hello</code>');
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.hasAttribute('code')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const codeAfterOff = [...paragraph.getChildren()].filter(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('code'),
		);
		expect(codeAfterOff).toHaveLength(0);
		await editor.destroy();
	});

	it('code command strips visual inline attributes from selected text', async () => {
		const editor = await TestEditor.create({}, ALL_INLINE);
		editor.setData('<p><sub><sup><u><s><em><strong>x</strong></em></s></u></sup></sub></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const coded = paragraph.getChild(0) as model.Text;
		expect(coded.getAttribute('code')).toBe(true);
		expect(coded.hasAttribute('bold')).toBe(false);
		expect(coded.hasAttribute('italic')).toBe(false);
		expect(coded.hasAttribute('underline')).toBe(false);
		expect(coded.hasAttribute('strikethrough')).toBe(false);
		expect(coded.hasAttribute('subscript')).toBe(false);
		expect(coded.hasAttribute('superscript')).toBe(false);
		expect(editor.getData()).toBe('<p><code>x</code></p>');
		await editor.destroy();
	});

	it('upcast strips visual inline attributes inside code regardless of nesting order', async () => {
		const editor = await TestEditor.create({}, ALL_INLINE);
		editor.setData('<p><code><strong><sub>a</sub></strong></code> <strong><sup><code>b</code></sup></strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const codeTexts = [...paragraph.getChildren()].filter(
			(child): child is model.Text => child instanceof model.Text && child.hasAttribute('code'),
		);
		expect(codeTexts.map(text => text.data)).toEqual(['a', 'b']);
		expect(codeTexts.every(text => !text.hasAttribute('bold'))).toBe(true);
		expect(codeTexts.every(text => !text.hasAttribute('subscript'))).toBe(true);
		expect(codeTexts.every(text => !text.hasAttribute('superscript'))).toBe(true);
		expect(editor.getData()).toBe('<p><code>a</code> <code>b</code></p>');
		await editor.destroy();
	});

	it('visual style commands are disabled inside code and skip code text in mixed selections', async () => {
		const editor = await TestEditor.create({}, ALL_INLINE);
		editor.setData('<p><code>x</code> y</p>');
		const boldCommand = editor.commands.get('bold')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const codeText = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(boldCommand.isEnabled).toBe(false);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(codeText.hasAttribute('bold')).toBe(false);
		const plainText = [...paragraph.getChildren()].find(
			(child): child is model.Text => child instanceof model.Text && child.data.includes('y'),
		)!;
		expect(plainText.hasAttribute('bold')).toBe(true);
		expect(editor.getData()).toBe('<p><code>x</code><strong> y</strong></p>');
		await editor.destroy();
	});

	it('collapsed code command sets pending code and clears pending visual styles', async () => {
		const editor = await TestEditor.create({}, ALL_INLINE);
		editor.setData('<p></p>');
		editor.execute('bold');
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('bold')).toBe(true);
		expect(editor.model.selection.hasAttribute('subscript')).toBe(true);

		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('code')).toBe(true);
		expect(editor.model.selection.hasAttribute('bold')).toBe(false);
		expect(editor.model.selection.hasAttribute('subscript')).toBe(false);
		await editor.destroy();
	});

	it('collapsed command inside existing code text sets an explicit pending off state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing]);
		editor.setData('<p><code>hi</code></p>');
		const command = editor.commands.get('code')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.value).toBe(true);

		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('code')).toBe(false);
		expect(command.value).toBe(false);
		await editor.destroy();
	});
});
