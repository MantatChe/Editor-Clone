// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	BoldEditing,
	ParagraphEditing,
	SubscriptEditing,
	SuperscriptEditing,
	TestEditor,
	UnderlineEditing,
} from './_helpers.js';

function keyEvent(key: string, ctrlKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true });
}

describe('UnderlineEditing', () => {
	it('extends schema to allow underline on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'underline')).toBe(true);
		await editor.destroy();
	});

	it('upcasts <u> to underline attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p><u>hi</u></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('underline')).toBe(true);
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('upcasts span text-decoration:underline', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p><span style="text-decoration: underline">hi</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('underline')).toBe(true);
		await editor.destroy();
	});

	it('does not treat line-through as underline', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p><span style="text-decoration: line-through">hi</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = [...paragraph.getChildren()].find(
			(child): child is model.Text => child instanceof model.Text && child.data === 'hi',
		);
		expect(text?.hasAttribute('underline')).not.toBe(true);
		await editor.destroy();
	});

	it('downcasts underline attribute to <u>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p><u>x</u></p>');
		expect(editor.getData()).toBe('<p><u>x</u></p>');
		await editor.destroy();
	});

	it('normalizes text-decoration spans to <u>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p><span style="text-decoration: underline">a</span></p>');
		expect(editor.getData()).toBe('<p><u>a</u></p>');
		await editor.destroy();
	});

	it('command toggles underline on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const underlineHello = [...paragraph.getChildren()].find(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('underline') && c.data === 'hello',
		);
		expect(underlineHello).toBeDefined();
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.hasAttribute('underline')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const underlineAfterOff = [...paragraph.getChildren()].filter(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('underline'),
		);
		expect(underlineAfterOff).toHaveLength(0);
		await editor.destroy();
	});

	it('does not underline a trailing whitespace included by a word selection (#9029)', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p>text next</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><u>text</u> next</p>');
		await editor.destroy();
	});

	it('command sets pending underline at collapsed selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p>hi</p>');
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('underline')).toBe(true);
		await editor.destroy();
	});

	it('command value is on when the collapsed caret is inside existing underline text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p><u>hi</u></p>');
		const command = editor.commands.get('underline')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(command.value).toBe(true);
		await editor.destroy();
	});

	it('collapsed command inside existing underline text sets an explicit pending off state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p><u>hi</u></p>');
		const command = editor.commands.get('underline')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.value).toBe(true);

		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('underline')).toBe(false);
		expect(command.value).toBe(false);
		await editor.destroy();
	});

	it('Ctrl+U fires underline command via keystrokes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p>hi</p>');
		const handled = editor.keystrokes.press(keyEvent('u'));
		expect(handled).toBe(true);
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('underline')).toBe(true);
		await editor.destroy();
	});

	it('applying underline to existing bold text wraps <u> without losing bold', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, UnderlineEditing]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toContain('<strong>x</strong>');
		expect(editor.getData()).toContain('<u>');
		await editor.destroy();
	});

	it('removes underline from a text node that also has bold', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, UnderlineEditing]);
		editor.setData('<p><u><strong>x</strong></u></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><strong>x</strong></p>');
		await editor.destroy();
	});

	it('keeps underline inside baseline-shift wrappers so decorated spaces move with script text', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			SubscriptEditing,
			SuperscriptEditing,
			UnderlineEditing,
		]);
		editor.setData('<p><sup> </sup><sub>x</sub></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const supSpace = paragraph.getChild(0) as model.Text;
		const subText = paragraph.getChild(1) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(supSpace));
		});
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(subText));
		});
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sup><u> </u></sup><sub><u>x</u></sub></p>');
		await editor.destroy();
	});
});
