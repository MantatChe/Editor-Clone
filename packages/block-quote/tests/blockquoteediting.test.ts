// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BlockQuote, TestEditor } from './_helpers.js';
import { Clipboard } from '../../clipboard/src/index.js';

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('BlockQuoteEditing', () => {
	it('registers a container schema that can hold paragraphs and nested quotes', async () => {
		const editor = await TestEditor.create();
		const schema = editor.model.schema;
		const quote = new model.Element('blockQuote');
		expect(schema.isRegistered('blockQuote')).toBe(true);
		expect(schema.checkChild(editor.model.getRoot('main')!, 'blockQuote')).toBe(true);
		expect(schema.checkChild(quote, 'paragraph')).toBe(true);
		expect(schema.checkChild(quote, 'blockQuote')).toBe(true);
		await editor.destroy();
	});

	it('round-trips a blockquote with multiple paragraphs', async () => {
		const editor = await TestEditor.create();
		editor.setData('<blockquote><p>A</p><p>B</p></blockquote>');
		const root = editor.model.getRoot('main')!;
		const quote = root.getChild(0) as model.Element;
		expect(quote.name).toBe('blockQuote');
		expect([...quote.getChildren()].map(child => (child as model.Element).name)).toEqual([
			'paragraph',
			'paragraph',
		]);
		expect(editor.getData()).toBe('<blockquote><p>A</p><p>B</p></blockquote>');
		await editor.destroy();
	});

	it('row 14723 / reference-editor#16812: two sequential blockquote elements stay separate', async () => {
		const editor = await TestEditor.create();
		editor.setData('<blockquote><p>First</p></blockquote><blockquote><p>Second</p></blockquote>');
		const root = editor.model.getRoot('main')!;

		expect(root.childCount).toBe(2);
		expect((root.getChild(0) as model.Element).name).toBe('blockQuote');
		expect((root.getChild(1) as model.Element).name).toBe('blockQuote');
		expect(editor.getData()).toBe(
			'<blockquote><p>First</p></blockquote><blockquote><p>Second</p></blockquote>',
		);
		await editor.destroy();
	});

	it('row 13597 / reference-editor#14994: pasted blockquote keeps the quote container', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, BlockQuote, Clipboard]);

		editor.editing.view.fire('paste', createPasteEvent('<blockquote><p>Quoted</p></blockquote>', 'Quoted'));

		expect(editor.getData()).toBe('<blockquote><p>Quoted</p></blockquote>');
		await editor.destroy();
	});

	it('row 13395 / reference-editor#14684: block quote data element can be configured to q', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const editor = await TestEditor.create({ blockQuote: { element: 'q' } }, [Paragraph, BlockQuote]);
		editor.setData('<q><p>Custom quote</p></q>');

		const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(quote.name).toBe('blockQuote');
		expect(editor.getData()).toBe('<q><p>Custom quote</p></q>');

		const paragraph = quote.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('blockQuote');

		expect(editor.getData()).toBe('<p>Custom quote</p>');
		await editor.destroy();
	});

	it('wraps the selected root paragraphs and toggles back to paragraphs', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p><p>B</p><p>C</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(1) as model.Element, 'end'),
				),
			);
		});

		editor.execute('blockQuote');
		expect(editor.getData()).toBe('<blockquote><p>A</p><p>B</p></blockquote><p>C</p>');
		expect(editor.commands.get('blockQuote')?.value).toBe(true);

		editor.execute('blockQuote');
		expect(editor.getData()).toBe('<p>A</p><p>B</p><p>C</p>');
		await editor.destroy();
	});

	it('wraps a paragraph inside an existing quote as a nested quote', async () => {
		const editor = await TestEditor.create();
		editor.setData('<blockquote><p>A</p><p>B</p></blockquote>');
		const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = quote.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(second, 0));
		});

		editor.execute('blockQuote', { forceValue: true });
		expect(editor.getData()).toBe('<blockquote><p>A</p><blockquote><p>B</p></blockquote></blockquote>');
		await editor.destroy();
	});

	it('exits an empty paragraph from a quote on insertParagraph', async () => {
		const editor = await TestEditor.create();
		editor.setData('<blockquote><p></p></blockquote>');
		const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const empty = quote.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(empty, 0));
		});

		const event = new InputEvent('beforeinput', { inputType: 'insertParagraph', cancelable: true });
		editor.editing.view.fire('beforeinput', event);

		expect(editor.getData()).toBe('<p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(editor.model.getRoot('main')!.getChild(0));
		await editor.destroy();
	});

	it('keeps the paragraph after a blockquote-with-list outside the quote (row 6078 / reference-editor#1580)', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const { ListEditing } = await import('../../list/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, ListEditing]);
		editor.setData('<blockquote><ul><li>list Item</li></ul></blockquote><p>paragraph</p>');

		expect(editor.getData()).toBe('<blockquote><ul><li>list Item</li></ul></blockquote><p>paragraph</p>');
		expect((editor.model.getRoot('main')!.getChild(1) as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 11189 / reference-editor#11383: blockQuote wraps only the selected block inside a list item', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const { ListEditing } = await import('../../list/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, ListEditing]);
		editor.setData('<ul><li><p>Before</p><p>Quote me</p><p>After</p></li><li>Next</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const quotedParagraph = item.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(quotedParagraph)));

		editor.execute('blockQuote');

		expect(editor.getData()).toBe(
			'<ul><li><p>Before</p><blockquote><p>Quote me</p></blockquote><p>After</p></li><li>Next</li></ul>',
		);
		await editor.destroy();
	});

	it('row 12558 / reference-editor#13311: blockQuote command leaves cross-boundary paragraph-to-quote selection intact', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote]);
		editor.setData('<p>Before</p><blockquote><p>Quoted</p></blockquote><p>After</p>');
		const root = editor.model.getRoot('main')!;
		const before = root.getChild(0) as model.Element;
		const quote = root.getChild(1) as model.Element;
		const quoted = quote.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(before, 2), writer.createPositionAt(quoted, 4)),
			);
		});
		const selectedRange = editor.model.selection.getFirstRange()!;
		const startPath = selectedRange.start.path;
		const endPath = selectedRange.end.path;

		editor.execute('blockQuote');

		expect(editor.getData()).toBe('<p>Before</p><blockquote><p>Quoted</p></blockquote><p>After</p>');
		const afterRange = editor.model.selection.getFirstRange()!;
		expect(afterRange.start.path).toEqual(startPath);
		expect(afterRange.end.path).toEqual(endPath);
		await editor.destroy();
	});

	it('row 9507 / reference-editor#8979: getData works after setting an empty table inside a blockquote', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const { TableEditing } = await import('../../table/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, TableEditing]);

		editor.setData(
			'<blockquote><figure class="table"><table><tbody><tr><td>&nbsp;</td></tr></tbody></table></figure></blockquote>',
		);

		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toBe(
			'<blockquote><table><tr><td><p></p></td></tr></table></blockquote>',
		);
		await editor.destroy();
	});

	it('row 10911 / reference-editor#10991: undo and redo stay stable after deleting across a paragraph/blockquote boundary', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const { Undo } = await import('../../undo/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, Undo]);
		editor.setData('<p>Alpha words</p><blockquote><p>Quoted words</p></blockquote>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		const quote = root.getChild(1) as model.Element;
		const quotedParagraph = quote.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.remove(
				writer.createRange(
					writer.createPositionAt(paragraph, 6),
					writer.createPositionAt(quotedParagraph, 6),
				),
			);
		});
		const afterDelete = editor.getData();

		for (const commandName of ['undo', 'redo', 'undo'] as const) {
			expect(() => editor.execute(commandName)).not.toThrow();
		}
		expect(editor.getData()).toBe('<p>Alpha words</p><blockquote><p>Quoted words</p></blockquote>');
		editor.execute('redo');
		expect(editor.getData()).toBe(afterDelete);
		await editor.destroy();
	});

	it('reverse row 28226 / tinymce#6186: deleting all quote text keeps an empty blockquote', async () => {
		const { Paragraph } = await import('@editor-clone/paragraph');
		const { Typing } = await import('../../typing/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, Typing]);
		editor.setData('<blockquote><p>Quoted text</p></blockquote>');
		const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const quotedParagraph = quote.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(quotedParagraph, 0),
					writer.createPositionAt(quotedParagraph, 'end'),
				),
			);
		});

		const event = new InputEvent('beforeinput', {
			inputType: 'deleteContentBackward',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<blockquote><p></p></blockquote>');
		await editor.destroy();
	});

	it('registers a toolbar toggle bound to the command', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('blockQuote')).toBe(true);
		const button = editor.ui.componentFactory.create('blockQuote');
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Block quote');
		expect(button.element?.getAttribute('aria-pressed')).toBe('false');
		await editor.destroy();
	});
});
