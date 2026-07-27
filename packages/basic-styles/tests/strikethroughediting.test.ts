// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	BoldEditing,
	ParagraphEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	TestEditor,
	UnderlineEditing,
} from './_helpers.js';

function keyEvent(key: string, ctrlKey = true, shiftKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, shiftKey, bubbles: true });
}

describe('StrikethroughEditing', () => {
	it('extends schema to allow strikethrough on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'strikethrough')).toBe(true);
		await editor.destroy();
	});

	it('upcasts <s> to strikethrough attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><s>hi</s></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('strikethrough')).toBe(true);
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('upcasts legacy <strike> and normalizes to <s>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><strike>hi</strike></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('strikethrough')).toBe(true);
		expect(editor.getData()).toBe('<p><s>hi</s></p>');
		await editor.destroy();
	});

	it('upcasts <del> and normalizes to <s>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><del>hi</del></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('strikethrough')).toBe(true);
		expect(editor.getData()).toBe('<p><s>hi</s></p>');
		await editor.destroy();
	});

	it('upcasts span text-decoration:line-through', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><span style="text-decoration: line-through">hi</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('strikethrough')).toBe(true);
		await editor.destroy();
	});

	it('does not treat underline as strikethrough', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><span style="text-decoration: underline">hi</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = [...paragraph.getChildren()].find(
			(child): child is model.Text => child instanceof model.Text && child.data === 'hi',
		);
		expect(text?.hasAttribute('strikethrough')).not.toBe(true);
		await editor.destroy();
	});

	it('downcasts strikethrough attribute to <s>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><s>x</s></p>');
		expect(editor.getData()).toBe('<p><s>x</s></p>');
		await editor.destroy();
	});

	it('normalizes text-decoration spans to <s>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><span style="text-decoration: line-through">a</span></p>');
		expect(editor.getData()).toBe('<p><s>a</s></p>');
		await editor.destroy();
	});

	it('command toggles strikethrough on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const struckHello = [...paragraph.getChildren()].find(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('strikethrough') && c.data === 'hello',
		);
		expect(struckHello).toBeDefined();
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.hasAttribute('strikethrough')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const struckAfterOff = [...paragraph.getChildren()].filter(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('strikethrough'),
		);
		expect(struckAfterOff).toHaveLength(0);
		await editor.destroy();
	});

	it('does not strike a trailing whitespace included by a word selection (#9029)', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p>text next</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><s>text</s> next</p>');
		await editor.destroy();
	});

	it('command sets pending strikethrough at collapsed selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p>hi</p>');
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('strikethrough')).toBe(true);
		await editor.destroy();
	});

	it('command value is on when the collapsed caret is inside existing strikethrough text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><s>hi</s></p>');
		const command = editor.commands.get('strikethrough')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(command.value).toBe(true);
		await editor.destroy();
	});

	it('collapsed command inside existing strikethrough text sets an explicit pending off state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p><s>hi</s></p>');
		const command = editor.commands.get('strikethrough')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.value).toBe(true);

		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('strikethrough')).toBe(false);
		expect(command.value).toBe(false);
		await editor.destroy();
	});

	it('Ctrl+Shift+X fires strikethrough command via keystrokes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, StrikethroughEditing]);
		editor.setData('<p>hi</p>');
		const handled = editor.keystrokes.press(keyEvent('x'));
		expect(handled).toBe(true);
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('strikethrough')).toBe(true);
		await editor.destroy();
	});

	it('applying strikethrough to existing bold text wraps <s> without losing bold', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, StrikethroughEditing]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toContain('<strong>x</strong>');
		expect(editor.getData()).toContain('<s>');
		await editor.destroy();
	});

	it('removes strikethrough from a text node that also has underline', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing, StrikethroughEditing]);
		editor.setData('<p><s><u>x</u></s></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><u>x</u></p>');
		await editor.destroy();
	});

	it('keeps strikethrough inside baseline-shift wrappers so struck spaces move with script text', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			SubscriptEditing,
			SuperscriptEditing,
			StrikethroughEditing,
		]);
		editor.setData('<p><sup> </sup><sub>x</sub></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const supSpace = paragraph.getChild(0) as model.Text;
		const subText = paragraph.getChild(1) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(supSpace));
		});
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(subText));
		});
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sup><s> </s></sup><sub><s>x</s></sub></p>');
		await editor.destroy();
	});
});
