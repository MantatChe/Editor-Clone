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

describe('SuperscriptEditing', () => {
	it('extends schema to allow superscript on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'superscript')).toBe(true);
		await editor.destroy();
	});

	it('upcasts <sup> to superscript attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		editor.setData('<p><sup>hi</sup></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('superscript')).toBe(true);
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('downcasts superscript attribute to <sup>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		editor.setData('<p><sup>x</sup></p>');
		expect(editor.getData()).toBe('<p><sup>x</sup></p>');
		await editor.destroy();
	});

	it('collapses nested <sup> wrappers on export', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		editor.setData('<p><sup><sup>x</sup></sup></p>');
		expect(editor.getData()).toBe('<p><sup>x</sup></p>');
		await editor.destroy();
	});

	it('command toggles superscript on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p><sup>hello</sup> world</p>');
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.hasAttribute('superscript')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>hello world</p>');
		await editor.destroy();
	});

	it('command sets pending superscript at collapsed selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		editor.setData('<p>hi</p>');
		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('superscript')).toBe(true);
		await editor.destroy();
	});

	it('command value is on when the collapsed caret is inside existing superscript text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		editor.setData('<p><sup>hi</sup></p>');
		const command = editor.commands.get('superscript')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(command.value).toBe(true);
		await editor.destroy();
	});

	it('collapsed command inside existing superscript text sets an explicit pending off state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing]);
		editor.setData('<p><sup>hi</sup></p>');
		const command = editor.commands.get('superscript')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.value).toBe(true);

		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('superscript')).toBe(false);
		expect(command.value).toBe(false);
		await editor.destroy();
	});

	it('superscript replaces subscript on selected text', async () => {
		const editor = await TestEditor.create({}, SCRIPT_PLUGINS);
		editor.setData('<p><sub>x</sub></p>');
		let paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		let text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		text = paragraph.getChild(0) as model.Text;
		expect(text.getAttribute('superscript')).toBe(true);
		expect(text.hasAttribute('subscript')).toBe(false);
		expect(editor.getData()).toBe('<p><sup>x</sup></p>');
		await editor.destroy();
	});

	it('collapsed superscript clears pending subscript', async () => {
		const editor = await TestEditor.create({}, SCRIPT_PLUGINS);
		editor.setData('<p></p>');

		editor.execute('subscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('subscript')).toBe(true);

		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.getAttribute('superscript')).toBe(true);
		expect(editor.model.selection.hasAttribute('subscript')).toBe(false);
		await editor.destroy();
	});

	it('malformed model state carrying both baseline attributes exports as superscript only', async () => {
		const editor = await TestEditor.create({}, SCRIPT_PLUGINS);
		editor.setData('<p>x</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setAttribute('subscript', true, text);
			writer.setAttribute('superscript', true, text);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sup>x</sup></p>');
		await editor.destroy();
	});

	it('visual command skips code text in mixed selections', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, SuperscriptEditing]);
		editor.setData('<p><code>x</code> y</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const codeText = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(codeText.hasAttribute('superscript')).toBe(false);
		expect(editor.getData()).toBe('<p><code>x</code><sup> y</sup></p>');
		await editor.destroy();
	});

	it('applying superscript to existing bold text wraps <sup> without losing bold', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, SuperscriptEditing]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sup><strong>x</strong></sup></p>');
		await editor.destroy();
	});

	it('row 13682 / reference-editor#15117: applying bold inside <sup> keeps the selected text nested in superscript', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, SuperscriptEditing]);
		editor.setData('<p><sup>abcd</sup></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, 3)),
			);
		});
		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sup>a<strong>bc</strong>d</sup></p>');
		await editor.destroy();
	});

	it('moves existing underline with superscript when decorated bold spaces are shifted', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			UnderlineEditing,
			SuperscriptEditing,
		]);
		editor.setData('<p><u><strong> </strong></u></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sup><u><strong> </strong></u></sup></p>');
		await editor.destroy();
	});

	it('moves existing strikethrough with superscript when decorated bold text is shifted', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			StrikethroughEditing,
			SuperscriptEditing,
		]);
		editor.setData('<p><s><strong>x</strong></s></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><sup><s><strong>x</strong></s></sup></p>');
		await editor.destroy();
	});
});
