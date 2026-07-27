// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { FontColorEditing } from '@editor-clone/color';
import { model } from '@editor-clone/engine';
import { Image, IMAGE_BLOCK } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { LIST_INDENT_ATTRIBUTE } from '../src/index.js';
import { List, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus P0/P1 list regressions', () => {
	it('row 261 joins a paragraph after a list into the previous list item on Backspace', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>item</li></ul><p>after</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ul><li>itemafter</li></ul>');
		await editor.destroy();
	});

	it('row 261 joins the next list item into the current item on Delete', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>one</li><li>two</li><li>three</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(second, 'end'));
		});

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ul><li>one</li><li>twothree</li></ul>');
		await editor.destroy();
	});

	it('row 261 joins a following paragraph into the last list item on Delete', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>one</li><li>two</li></ul><p>after</p>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const last = list.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(last, 'end'));
		});

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ul><li>one</li><li>twoafter</li></ul>');
		await editor.destroy();
	});

	it('row 2384 keeps headings inside list items valid because this schema supports multiblock list items', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li><h2>dfdd</h2></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;

		expect(editor.model.schema.checkChild(item, 'heading2')).toBe(true);
		expect(editor.getData()).toBe('<ul><li><h2>dfdd</h2></li></ul>');
		await editor.destroy();
	});

	it('row 5630 keeps textual block elements attached to list items instead of extracting them after setData', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ul><li>Foo<p>Bar</p><h1>Bim</h1></li><li><p>XXX</p></li><li><p>YYY</p></li></ul>',
		);

		const data = editor.getData();
		expect(data).toContain('<ul>');
		expect(data).toContain('<li><p>Foo</p><p>Bar</p><p>Bim</p></li>');
		expect(data).toContain('<li><p>XXX</p></li>');
		expect(data).toContain('<li><p>YYY</p></li>');
		expect(data).not.toContain('</ul><p>Bar</p>');
		await editor.destroy();
	});

	it('row 8355 / reference-editor#7397: inserting a block image inside a numbered list keeps the same list', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Image]);
		editor.setData('<ol><li>One</li><li>Two</li></ol>');
		const root = editor.model.getRoot('main')!;
		const list = root.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstItem, 'end')));

		editor.execute('insertImage', { src: PNG });

		expect(root.childCount).toBe(1);
		expect((root.getChild(0) as model.Element).name).toBe('list');
		expect((firstItem.getChild(1) as model.Element).name).toBe(IMAGE_BLOCK);
		expect(editor.getData()).toContain(
			`<ol><li>One<figure class="image"><img src="${PNG}" alt=""></figure><p></p></li><li>Two</li></ol>`,
		);
		await editor.destroy();
	});

	it('serializes trailing spaces in list items as non-breaking spaces and survives setData(getData()) (row 15795 / reference-editor#18960)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>first </li><li>second </li></ul>');

		const firstData = editor.getData();
		expect(firstData).toBe('<ul><li>first&nbsp;</li><li>second&nbsp;</li></ul>');

		editor.setData(firstData);
		expect(editor.getData()).toBe(firstData);
		await editor.destroy();
	});

	it('round-trips Google Docs ordered-list style metadata (row 9403 / reference-editor#8845)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol style="list-style-type: lower-roman;"><li>Alpha</li></ol>');

		const firstData = editor.getData();
		expect(firstData).toBe('<ol style="list-style-type: lower-roman"><li>Alpha</li></ol>');

		editor.setData(firstData);
		expect(editor.getData()).toBe(firstData);
		await editor.destroy();
	});

	it('does not throw when replacing spellchecked colored text inside a list item (row 9754 / reference-editor#9325)', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, FontColorEditing]);
		editor.setData('<ul><li><span style="color: #ff0000">helllo</span></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;

		expect(() => {
			editor.model.change(writer => {
				writer.remove(writer.createRangeIn(item));
				writer.insertText('hello', { fontColor: '#ff0000' }, item, 0);
				writer.setSelection(writer.createPositionAt(item, 'end'));
			});
		}).not.toThrow();

		expect(editor.getData()).toBe(
			'<ul><li style="color: #ff0000"><span style="color: #ff0000">hello</span></li></ul>',
		);
		await editor.destroy();
	});

	it('does not throw when an indented numbered-list split is followed by Delete (row 9399 / reference-editor#8838)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>A</li><li>B</li><li>C</li><li>D</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		const third = list.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.setAttribute(LIST_INDENT_ATTRIBUTE, 1, second);
			writer.setAttribute(LIST_INDENT_ATTRIBUTE, 0, third);
			writer.setSelection(writer.createPositionAt(second, 'end'));
		});

		expect(() => {
			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			);
			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }),
			);
		}).not.toThrow();

		expect(editor.getData()).toContain('<ol>');
		await editor.destroy();
	});
});
