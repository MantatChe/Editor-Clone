// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/dist/index.js';
import { BoldEditing, ParagraphEditing, TestEditor } from './_helpers.js';

function keyEvent(key: string, ctrlKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true });
}

class LinkAttributeProbeEditing extends Plugin {
	static override readonly pluginName = 'LinkAttributeProbeEditing';

	override init(): void {
		this.editor.model.schema.extend('$text', { allowAttributes: ['linkHref'] });
	}
}

describe('BoldEditing', () => {
	it('extends schema to allow bold on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'bold')).toBe(true);
		await editor.destroy();
	});

	it('upcasts <strong> to bold attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><strong>hi</strong></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('bold')).toBe(true);
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('upcasts <b> to bold attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><b>hi</b></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('upcasts span font-weight:bold', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><span style="font-weight: bold">hi</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('upcasts span font-weight:700', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><span style="font-weight:700">hi</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('row 10943 / reference-editor#11045: GHS-enabled bold inline styles can still be toggled off', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'span', styles: true, classes: true, attributes: true }],
				},
			},
			[ParagraphEditing, BoldEditing, GeneralHtmlSupport],
		);
		editor.setData('<p><span style="font-weight:bold">Bold</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});
		editor.execute('bold');

		expect(editor.getData()).toBe('<p>Bold</p>');
		await editor.destroy();
	});

	it('downcasts bold attribute to <strong>', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><strong>x</strong></p>');
		expect(editor.getData()).toBe('<p><strong>x</strong></p>');
		await editor.destroy();
	});

	it('command toggles bold on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			const start = writer.createPositionBefore(text);
			writer.setSelection(writer.createRange(start, start.getShiftedBy(5)));
		});

		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const boldHello = [...paragraph.getChildren()].find(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('bold') && c.data === 'hello',
		);
		expect(boldHello).toBeDefined();
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.hasAttribute('bold')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const boldAfterOff = [...paragraph.getChildren()].filter(
			(c): c is model.Text => c instanceof model.Text && c.hasAttribute('bold'),
		);
		expect(boldAfterOff).toHaveLength(0);
		await editor.destroy();
	});

	it('row 14727 / reference-editor#16819: applying bold to a very long paragraph does not overflow the call stack', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		const longText = 'word '.repeat(5000).trim();
		editor.setData(`<p>${longText}</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});

		expect(() => editor.execute('bold')).not.toThrow();
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(
			[...paragraph.getChildren()].every(child => child instanceof model.Text && child.getAttribute('bold') === true),
		).toBe(true);
		await editor.destroy();
	});

	it('collapses to the range end after bolding a backward selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
				{ backward: true },
			);
		});

		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toContain('<strong>hello</strong>');
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(5);
		expect(editor.model.selection.hasAttribute('bold')).toBe(true);

		await editor.destroy();
	});

	it('preserves a selected link range while toggling bold (#577 corpus replay)', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, LinkAttributeProbeEditing, BoldEditing]);
		editor.setData('<p>linked text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setAttribute('linkHref', 'https://example.test', writer.createRangeOn(text));
			writer.setSelection(writer.createRangeOn(text));
		});

		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.isCollapsed).toBe(false);
		expect((paragraph.getChild(0) as model.Text).getAttribute('bold')).toBe(true);

		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.isCollapsed).toBe(false);
		expect([...paragraph.getChildren()].some(child => child instanceof model.Text && child.getAttribute('bold') === true)).toBe(
			false,
		);
		await editor.destroy();
	});

	it('command bolds only the selected substring, not the whole paragraph', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		editor.execute('bold');

		const texts = [...paragraph.getChildren()].filter((c): c is model.Text => c instanceof model.Text);
		const boldData = texts
			.filter(t => t.hasAttribute('bold'))
			.map(t => t.data)
			.join('');
		const plainData = texts
			.filter(t => !t.hasAttribute('bold'))
			.map(t => t.data)
			.join('');
		expect(boldData).toBe('hello');
		expect(plainData).toBe(' world');

		await editor.destroy();
	});

	it('command sets pending bold at collapsed selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>hi</p>');
		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('bold')).toBe(true);
		await editor.destroy();
	});


	it('row 11718 / reference-editor#12114: selecting text after enabling pending bold does not throw', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>word</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		expect(() => editor.execute('bold')).not.toThrow();
		expect(() => {
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, 3)),
				);
			});
		}).not.toThrow();
		expect(editor.model.selection.isCollapsed).toBe(false);
		await editor.destroy();
	});

	it('command value is on when the collapsed caret is inside existing bold text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><strong>hi</strong></p>');
		const command = editor.commands.get('bold')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(command.value).toBe(true);
		await editor.destroy();
	});

	it('collapsed command inside existing bold text sets an explicit pending off state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><strong>hi</strong></p>');
		const command = editor.commands.get('bold')!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.value).toBe(true);

		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('bold')).toBe(false);
		expect(command.value).toBe(false);
		await editor.destroy();
	});

	it('Ctrl+B fires bold command via keystrokes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>hi</p>');
		const handled = editor.keystrokes.press(keyEvent('b'));
		expect(handled).toBe(true);
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.model.selection.hasAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('nested strong produces single bold attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><strong><strong>x</strong></strong></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.hasAttribute('bold')).toBe(true);
		await editor.destroy();
	});
});
