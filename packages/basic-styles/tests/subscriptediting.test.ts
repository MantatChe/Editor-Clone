// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	BoldEditing,
	CodeEditing,
	ParagraphEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	TestEditor,
	UnderlineEditing,
} from './_helpers.js';

const SCRIPT_PLUGINS = [ParagraphEditing, SubscriptEditing, SuperscriptEditing] as const;

describe('SubscriptEditing', () => {
	it('extends schema to allow subscript on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'subscript')).toBe(true);
		await editor.destroy();
	});

	it('upcasts <sub> to subscript attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		editor.setData('<p><sub>hi</sub></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('subscript')).toBe(true);
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('downcasts subscript attribute to <sub>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		editor.setData('<p><sub>x</sub></p>');
		expect(editor.getData()).toBe('<p><sub>x</sub></p>');
		await editor.destroy();
	});

	it('collapses nested <sub> wrappers on export', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		editor.setData('<p><sub><sub>x</sub></sub></p>');
		expect(editor.getData()).toBe('<p><sub>x</sub></p>');
		await editor.destroy();
	});

	it('command toggles subscript on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p><sub>hello</sub> world</p>');
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.hasAttribute('subscript')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>hello world</p>');
		await editor.destroy();
	});

	it('command sets pending subscript at collapsed selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		editor.setData('<p>hi</p>');
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('subscript')).toBe(true);
		await editor.destroy();
	});

	it('command value is on when the collapsed caret is inside existing subscript text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		editor.setData('<p><sub>hi</sub></p>');
		const command = editor.commands.get('subscript')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(command.value).toBe(true);
		await editor.destroy();
	});

	it('collapsed command inside existing subscript text sets an explicit pending off state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SubscriptEditing]);
		editor.setData('<p><sub>hi</sub></p>');
		const command = editor.commands.get('subscript')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.value).toBe(true);

		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('subscript')).toBe(false);
		expect(command.value).toBe(false);
		await editor.destroy();
	});

	it('subscript replaces superscript on selected text', async () => {
		const editor = await TestEditor.create({}, SCRIPT_PLUGINS);
		editor.setData('<p><sup>x</sup></p>');
		let paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		let text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		text = paragraph.getChild(0) as model.Text;
		expect(text.getAttribute('subscript')).toBe(true);
		expect(text.hasAttribute('superscript')).toBe(false);
		expect(editor.getData()).toBe('<p><sub>x</sub></p>');
		await editor.destroy();
	});

	it('collapsed subscript clears pending superscript', async () => {
		const editor = await TestEditor.create({}, SCRIPT_PLUGINS);
		editor.setData('<p></p>');

		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('superscript')).toBe(true);

		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.getAttribute('subscript')).toBe(true);
		expect(editor.model.selection.hasAttribute('superscript')).toBe(false);
		await editor.destroy();
	});

	it('upcast keeps the innermost baseline when subscript and superscript are nested', async () => {
		const editor = await TestEditor.create({}, SCRIPT_PLUGINS);
		editor.setData('<p><sub><sup>x</sup></sub> <sup><sub>y</sub></sup></p>');
		expect(editor.getData()).toBe('<p><sup>x</sup> <sub>y</sub></p>');
		await editor.destroy();
	});

	it('visual command skips code text in mixed selections', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, SubscriptEditing]);
		editor.setData('<p><code>x</code> y</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const codeText = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(codeText.hasAttribute('subscript')).toBe(false);
		expect(editor.getData()).toBe('<p><code>x</code><sub> y</sub></p>');
		await editor.destroy();
	});

	it('applying subscript to existing bold text wraps <sub> without losing bold', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, SubscriptEditing]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sub><strong>x</strong></sub></p>');
		await editor.destroy();
	});

	it('moves existing underline with subscript when decorated bold spaces are shifted', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, UnderlineEditing, SubscriptEditing]);
		editor.setData('<p><u><strong> </strong></u></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sub><u><strong> </strong></u></sub></p>');
		await editor.destroy();
	});

	it('moves existing strikethrough with subscript when decorated bold text is shifted', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			StrikethroughEditing,
			SubscriptEditing,
		]);
		editor.setData('<p><s><strong>x</strong></s></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sub><s><strong>x</strong></s></sub></p>');
		await editor.destroy();
	});
});
