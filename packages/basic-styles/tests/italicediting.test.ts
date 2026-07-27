// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ItalicEditing, ParagraphEditing, TestEditor } from './_helpers.js';

function keyEvent(key: string, ctrlKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true });
}

describe('ItalicEditing', () => {
	it('extends schema to allow italic on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'italic')).toBe(true);
		await editor.destroy();
	});

	it('upcasts <em> to italic attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p><em>hi</em></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('italic')).toBe(true);
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('upcasts <i> to italic attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p><i>hi</i></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('italic')).toBe(true);
		await editor.destroy();
	});

	it('upcasts span font-style:italic', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p><span style="font-style: italic">hi</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('italic')).toBe(true);
		await editor.destroy();
	});

	it('downcasts italic attribute to <em>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p><em>x</em></p>');
		expect(editor.getData()).toBe('<p><em>x</em></p>');
		await editor.destroy();
	});

	it('row 14621 / reference-editor#16654: applying italic serializes emphasis with <em>, never <i>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p>accessible emphasis</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 10)),
			);
		});

		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><em>accessible</em> emphasis</p>');
		expect(editor.getData()).not.toContain('<i');
		await editor.destroy();
	});

	it('normalizes <i> and font-style spans to <em>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p><i>a</i><span style="font-style: italic">b</span></p>');
		expect(editor.getData()).toBe('<p><em>ab</em></p>');
		expect(editor.getData()).not.toContain('<i');
		expect(editor.getData()).not.toContain('font-style');
		await editor.destroy();
	});

	it('command toggles italic on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const italicHello = [...paragraph.getChildren()].find(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('italic') && c.data === 'hello',
		);
		expect(italicHello).toBeDefined();
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.hasAttribute('italic')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const italicAfterOff = [...paragraph.getChildren()].filter(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('italic'),
		);
		expect(italicAfterOff).toHaveLength(0);
		await editor.destroy();
	});

	it('command sets pending italic at collapsed selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p>hi</p>');
		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('italic')).toBe(true);
		await editor.destroy();
	});

	it('command value is on when the collapsed caret is inside existing italic text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p><em>hi</em></p>');
		const command = editor.commands.get('italic')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(command.value).toBe(true);
		await editor.destroy();
	});

	it('collapsed command inside existing italic text sets an explicit pending off state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p><em>hi</em></p>');
		const command = editor.commands.get('italic')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.value).toBe(true);

		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('italic')).toBe(false);
		expect(command.value).toBe(false);
		await editor.destroy();
	});

	it('Ctrl+I fires italic command via keystrokes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicEditing]);
		editor.setData('<p>hi</p>');
		const handled = editor.keystrokes.press(keyEvent('i'));
		expect(handled).toBe(true);
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('italic')).toBe(true);
		await editor.destroy();
	});

	it('keeps italic outside bold for either input nesting order', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing]);

		editor.setData('<p><strong><em>x</em></strong></p>');
		expect(editor.getData()).toBe('<p><em><strong>x</strong></em></p>');

		editor.setData('<p><em><strong>x</strong></em></p>');
		expect(editor.getData()).toBe('<p><em><strong>x</strong></em></p>');
		await editor.destroy();
	});

	it('applying italic to existing bold text wraps <em> outside <strong>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><em><strong>x</strong></em></p>');
		await editor.destroy();
	});
});
