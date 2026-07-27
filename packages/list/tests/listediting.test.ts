// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Clipboard } from '../../clipboard/src/index.js';
import { FontColorEditing } from '@editor-clone/color';
import { model, view } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '@editor-clone/general-html-support';
import { Image, IMAGE_INLINE } from '@editor-clone/image';
import { Heading } from '@editor-clone/heading';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { Widget } from '@editor-clone/widget';
import { insertTextAtSelection } from '@editor-clone/typing';
import { HardBreak } from '../../hard-break/src/index.js';
import { HtmlComment } from '../../html-comment/src/index.js';
import { LIST_INDENT_ATTRIBUTE, LIST_ITEM_MODEL, LIST_MODEL, LIST_TYPE_ATTRIBUTE } from '../src/index.js';
import { List, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

function createPlainPasteEvent(text: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

function collectOrderedLists(element: view.ViewElement): view.ViewElement[] {
	const lists: view.ViewElement[] = [];
	if (element.name === 'ol') lists.push(element);
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewElement) lists.push(...collectOrderedLists(child));
	}
	return lists;
}

describe('ListEditing', () => {
	it('registers list schema with listItem type and indent attributes', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered(LIST_MODEL)).toBe(true);
		expect(editor.model.schema.isRegistered(LIST_ITEM_MODEL)).toBe(true);
		expect(editor.model.schema.checkChild(new model.Element(LIST_MODEL), LIST_ITEM_MODEL)).toBe(true);
		const item = new model.Element(LIST_ITEM_MODEL);
		expect(editor.model.schema.checkAttribute(item, LIST_TYPE_ATTRIBUTE)).toBe(true);
		expect(editor.model.schema.checkAttribute(item, LIST_INDENT_ATTRIBUTE)).toBe(true);
		await editor.destroy();
	});

	it('allows block content and nested lists inside a list item', async () => {
		const editor = await TestEditor.create();
		const item = new model.Element(LIST_ITEM_MODEL);
		expect(editor.model.schema.checkChild(item, 'paragraph')).toBe(true);
		expect(editor.model.schema.checkChild(item, 'heading2')).toBe(true);
		expect(editor.model.schema.checkChild(item, LIST_MODEL)).toBe(true);
		await editor.destroy();
	});

	it('row 12536 / reference-editor#13281: Enter below a left-aligned image in a list creates a new list item', async () => {
		const { Image } = await import('../../image/src/index.js');
		const { ImageStyle } = await import('../../image-style/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageStyle, List]);
		editor.setData(
			`<ol><li><figure class="image image-style-align-left"><img src="${PNG}"></figure><p></p></li></ol>`,
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const trailingParagraph = item.getChild(item.childCount - 1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(trailingParagraph, 0)));

		const event = new InputEvent('beforeinput', {
			inputType: 'insertParagraph',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			`<ol><li><figure class="image image-style-align-left"><img src="${PNG}" alt=""></figure></li><li><p></p></li></ol>`,
		);
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).parent).toBe(
			(list.getChild(1) as model.Element),
		);
		await editor.destroy();
	});

	it('upcasts and downcasts bulleted and numbered HTML lists', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A</li><li>B</li></ul><ol><li>One</li></ol>');
		const root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(2);
		const ul = root.getChild(0) as model.Element;
		const first = ul.getChild(0) as model.Element;
		expect(ul.name).toBe(LIST_MODEL);
		expect(first.name).toBe(LIST_ITEM_MODEL);
		expect(first.getAttribute(LIST_TYPE_ATTRIBUTE)).toBe('bulleted');
		expect(first.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(editor.getData()).toBe('<ul><li>A</li><li>B</li></ul><ol><li>One</li></ol>');
		await editor.destroy();
	});

	it('row 14776 / reference-editor#16919: adjacent unordered lists are not stripped or merged into one list', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>123</li></ul><ul><li>abc</li></ul>');

		expect(editor.model.getRoot('main')!.childCount).toBe(2);
		expect(editor.getData()).toBe('<ul><li>123</li></ul><ul><li>abc</li></ul>');
		await editor.destroy();
	});

	it('row 15164 / reference-editor#17694: consecutive unordered lists preserve their independent classes', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ul class="class1"><li>One</li></ul>' +
				'<ul class="class2"><li>Two</li></ul>' +
				'<ul class="class3 accent"><li>Three</li></ul>',
		);

		expect(editor.model.getRoot('main')!.childCount).toBe(3);
		expect(editor.getData()).toBe(
			'<ul class="class1"><li>One</li></ul>' +
				'<ul class="class2"><li>Two</li></ul>' +
				'<ul class="class3 accent"><li>Three</li></ul>',
		);
		await editor.destroy();
	});

	it('row 12876 / reference-editor#13872: preserves custom unordered list markers allowed by HTML support', async () => {
		const editor = await TestEditor.create();

		editor.setData("<ul style=\"list-style-type: '\u00b6 '\"><li>item 1</li></ul>");

		expect(editor.getData()).toBe("<ul style=\"list-style-type: '\u00b6 '\"><li>item 1</li></ul>");
		await editor.destroy();
	});

	it('row 29762 / tinymce#9751: direct HTML comments in lists are not wrapped as empty list items', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, HtmlComment]);

		editor.setData('<ol><li>test</li><!-- test comment --><!-- test comment2 --></ol>');

		expect(editor.getData()).toBe('<ol><li>test</li><!-- test comment --><!-- test comment2 --></ol>');
		expect(editor.getData()).not.toContain('<li><!-- test comment --></li>');
		await editor.destroy();
	});

	it('row 10757 / reference-editor#10792: supports list-style-type none on existing list styles', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul style="list-style-type:none"><li>A</li></ul>');

		expect(editor.getData()).toBe('<ul style="list-style-type: none"><li>A</li></ul>');
		await editor.destroy();
	});

	it('row 14831 / reference-editor#17014: preserves cjk-ideographic ordered list style', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol style="list-style-type:cjk-ideographic"><li>一</li><li>二</li></ol>');

		expect(editor.getData()).toBe('<ol style="list-style-type: cjk-ideographic"><li>一</li><li>二</li></ol>');
		await editor.destroy();
	});

	it('row 15112 / reference-editor#17595: preserves safe inline styles on unordered list containers', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ul style="list-style:none; padding:0; margin:0; font-size:13px; color:#888888;line-height:1.5; text-align: left; word-break: keep-all;">' +
				'<li>example li 1</li><li>example li 2</li>' +
				'</ul>',
		);

		const data = editor.getData();
		expect(data).toContain('style="');
		expect(data).toContain('list-style:none');
		expect(data).toContain('padding:0');
		expect(data).toContain('margin:0');
		expect(data).toContain('font-size:13px');
		expect(data).toContain('color:#888888');
		expect(data).toContain('line-height:1.5');
		expect(data).toContain('text-align:left');
		expect(data).toContain('word-break:keep-all');
		await editor.destroy();
	});

	it('unwraps lists nested in disallowed div containers (#3001)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<div><ul><li>foo</li></ul></div>');

		expect(editor.getData()).toBe('<ul><li>foo</li></ul>');
		await editor.destroy();
	});

	it('row 12617 / reference-editor#13414: invalid inline wrappers around list items are normalized without content loss', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<ol><font size="3"><span><li><b><u>TEST 1</u></b><font size="2"><span>text</span></font></li><li><b><u>TEST 2</u></b><font size="2"><span>text 2</span></font></li></span></font></ol>',
		);

		expect(editor.getData()).toBe('<ol><li>TEST 1text</li><li>TEST 2text 2</li></ol>');
		await editor.destroy();
	});

	it('row 14498 / reference-editor#16450: invalid ul text without li elements is not silently stripped', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<div>Action Plan:</div>' +
				'<ul>Complete the following steps until the problem is solved:<br>' +
				'1. Remove the CMOS battery for 20 seconds and then install it back.<br>' +
				'2. Replace the system CMOS battery<br>' +
				'3. If the issue persists, please choose "NO" in the subsequent emails.</ul>',
		);

		const data = editor.getData();
		expect(data).toContain('Action Plan:');
		expect(data).toContain('<ul><li>');
		expect(data).toContain('Complete the following steps until the problem is solved:');
		expect(data).toContain('Remove the CMOS battery for 20 seconds');
		expect(data).toContain('Replace the system CMOS battery');
		expect(data).toContain('please choose "NO"');
		expect(data).not.toBe('<p>Action Plan:</p><ul></ul>');
		await editor.destroy();
	});

	it('row 14585 / reference-editor#16600: invalid span wrappers around list items from LinkedIn keep the list text', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<ul>' +
				'<span><li>Providing Business Solutions for reporting and automation using Power BI, Power Apps, and Power Automate.<span class="white-space-pre"> </span></li></span>' +
				'<span><li>Ensuring appropriate documentation is in place for any deliverables.<span class="white-space-pre"> </span></li></span>' +
				'</ul>',
		);

		const data = editor.getData();
		expect(data).toContain('<ul><li>');
		expect(data).toContain(
			'Providing Business Solutions for reporting and automation using Power BI, Power Apps, and Power Automate.',
		);
		expect(data).toContain('Ensuring appropriate documentation is in place for any deliverables.');
		expect(data).not.toBe('<ul></ul>');
		expect(data).not.toContain('<span><li>');
		await editor.destroy();
	});

	it('preserves multi-block list item children through data round trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li><p>A</p><h2>Head</h2><ul><li>B</li></ul></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		expect(item.name).toBe(LIST_ITEM_MODEL);
		expect((item.getChild(0) as model.Element).name).toBe('paragraph');
		expect((item.getChild(1) as model.Element).name).toBe('heading2');
		expect((item.getChild(2) as model.Element).name).toBe(LIST_MODEL);
		expect(editor.getData()).toBe('<ul><li><p>A</p><h2>Head</h2><ul><li>B</li></ul></li></ul>');
		await editor.destroy();
	});

	it('row 12752 / reference-editor#13669: list items containing paragraph wrappers remain visible list items', async () => {
		const editor = await TestEditor.create();

		editor.setData('<ul><li>hello</li><li><p>hello2</p></li><li>hello3</li></ul>');

		expect(editor.getData()).toBe('<ul><li>hello</li><li><p>hello2</p></li><li>hello3</li></ul>');
		await editor.destroy();
	});

	it('row 13944 / reference-editor#15545: direct paragraph children inside list items do not remove the list', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, List, BoldEditing]);

		editor.setData(
			'<h2>Key Takeaways</h2>' +
				'<ul>' +
				'<li><p>Amazon gives <strong>20 hours</strong> of UPT per week.</p></li>' +
				'<li><p>UPT allows employees to <strong>manage personal obligations</strong>.</p></li>' +
				'</ul>',
		);

		expect(editor.getData()).toBe(
			'<h2>Key Takeaways</h2>' +
				'<ul>' +
				'<li><p>Amazon gives <strong>20 hours</strong> of UPT per week.</p></li>' +
				'<li><p>UPT allows employees to <strong>manage personal obligations</strong>.</p></li>' +
				'</ul>',
		);
		await editor.destroy();
	});

	it('row 13958 / reference-editor#15565: Enter in an empty GHS list inside a table cell exits without freezing or duplicating placeholders', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'div', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, List, GeneralHtmlSupport],
		);
		editor.setData('<table><tr><td><ul><li></li></ul></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const list = cell.getChild(1) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<table><tr><td><p></p></td></tr></table>');
		expect(cell.childCount).toBe(1);
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 12753 / reference-editor#13670: adjacent same-type lists stay separate after data round-trip', async () => {
		const editor = await TestEditor.create();

		editor.setData('<ul><li>first</li></ul><ul><li>second</li></ul>');

		expect(editor.model.getRoot('main')!.childCount).toBe(2);
		expect(editor.getData()).toBe('<ul><li>first</li></ul><ul><li>second</li></ul>');
		await editor.destroy();
	});

	it('pastes a list item slice into an existing list without invalid top-level list items', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>one</li><li>tw</li><li></li><li>four</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(list, 3));
		});

		editor.data.insertHtml(
			'<meta charset="utf-8">' +
				'<li data-pm-slice="3 3 [&quot;ul&quot;,null,&quot;li&quot;,null]"><p data-dovetail-attrs="{}">o</p></li>' +
				'<li><p data-dovetail-attrs="{}">three</p></li>',
		);

		const root = editor.model.getRoot('main')!;
		expect([...root.getChildren()].map(child => (child as model.Element).name)).toEqual([LIST_MODEL]);
		expect(editor.getData()).toBe(
			'<ul><li>one</li><li>tw</li><li></li><li><p>o</p></li><li><p>three</p></li><li>four</li></ul>',
		);
		await editor.destroy();
	});

	it('unwraps a multi-block list item back to root blocks', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li><p>A</p><h2>Head</h2></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('bulletedList');

		expect(editor.getData()).toBe('<p>A</p><h2>Head</h2>');
		await editor.destroy();
	});

	it('row 13118 / reference-editor#14273: converting selected nested list items to paragraphs preserves following items', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ul><li>item 1</li><li>item 2<ul><li>item 2.1<ul><li>item 2.1.1</li></ul></li></ul></li><li>item 3</li></ul>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item2 = list.getChild(1) as model.Element;
		const nestedList = [...item2.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const item21 = nestedList.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(item2, 0), writer.createPositionAt(item21, 'end')),
			);
		});

		editor.execute('bulletedList');

		expect(editor.getData()).toBe(
			'<ul><li>item 1</li></ul><p>item 2</p><p>item 2.1</p><ul><li>item 2.1.1</li><li>item 3</li></ul>',
		);
		await editor.destroy();
	});

	it('row 13118 / reference-editor#14273: toggling a middle list item splits the list instead of moving it after later items', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A</li><li>B</li><li>C</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('bulletedList');

		expect(editor.getData()).toBe('<ul><li>A</li></ul><p>B</p><ul><li>C</li></ul>');
		await editor.destroy();
	});

	it('wraps selected paragraphs into a bulleted list and toggles them back to paragraphs', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p><p>B</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(1) as model.Element, 'end'),
				),
			);
		});

		editor.execute('bulletedList');
		expect(editor.getData()).toBe('<ul><li>A</li><li>B</li></ul>');
		expect(editor.commands.get('bulletedList')?.value).toBe(true);

		editor.execute('bulletedList');
		expect(editor.getData()).toBe('<p>A</p><p>B</p>');
		await editor.destroy();
	});

	it('propagates a uniform font color to list item markers when wrapping colored text (#4361)', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, FontColorEditing]);
		editor.setData('<p><span style="color: #ff0000">colored bullet</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});

		editor.execute('bulletedList');

		expect(editor.getData()).toBe(
			'<ul><li style="color: #ff0000"><span style="color: #ff0000">colored bullet</span></li></ul>',
		);
		await editor.destroy();
	});

	it('row 29132 / tinymce#8168: applies a uniform font family to list item markers', async () => {
		const { FontColorEditing, FontFamilyEditing } = await import('@editor-clone/font');
		const editor = await TestEditor.create({}, [Paragraph, List, FontColorEditing, FontFamilyEditing]);
		editor.setData('<p><span style="font-family:Georgia, serif;color:#008000">Styled item</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		editor.execute('numberedList');

		expect(editor.getData()).toBe(
			'<ol><li style="color: #008000;font-family: Georgia, serif"><span style="color: #008000"><span style="font-family: Georgia, serif">Styled item</span></span></li></ol>',
		);
		await editor.destroy();
	});

	it('reverse row 28798 / tinymce#7261: applies a uniform font size to list item markers', async () => {
		const { FontSizeEditing } = await import('@editor-clone/font');
		const editor = await TestEditor.create({}, [Paragraph, List, FontSizeEditing]);
		editor.setData('<ul><li><span style="font-size: 24px">Alpha</span></li></ul>');

		expect(editor.getData()).toBe(
			'<ul><li style="font-size: 24px"><span style="font-size: 24px">Alpha</span></li></ul>',
		);
		await editor.destroy();
	});

	it('row 13498 / reference-editor#14852: changing font family inside an existing list item updates the marker font', async () => {
		const { FontFamilyEditing } = await import('@editor-clone/font');
		const editor = await TestEditor.create({}, [Paragraph, List, FontFamilyEditing]);
		editor.setData('<ol><li>Styled item</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeIn(item)));
		editor.execute('fontFamily', { value: 'Georgia, serif' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe(
			'<ol><li style="font-family: Georgia, serif"><span style="font-family: Georgia, serif">Styled item</span></li></ol>',
		);
		await editor.destroy();
	});

	it('row 11650/11654 / reference-editor#12017/#12021: applying a list keeps inline font size and color', async () => {
		const { FontColorEditing, FontSizeEditing } = await import('@editor-clone/font');
		const editor = await TestEditor.create({}, [Paragraph, List, FontColorEditing, FontSizeEditing]);
		editor.setData('<p><span style="font-size:32px;color:red">Styled</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		editor.execute('bulletedList');

		expect(editor.getData()).toBe(
			'<ul><li style="color: #ff0000;font-size: 32px"><span style="color: #ff0000"><span style="font-size: 32px">Styled</span></span></li></ul>',
		);
		await editor.destroy();
	});

	it('converts the current paragraph to a numbered list item', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>One</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		editor.execute('numberedList');

		expect(editor.getData()).toBe('<ol><li>One</li></ol>');
		expect(editor.commands.get('numberedList')?.value).toBe(true);
		await editor.destroy();
	});

	it('row 13821 / reference-editor#15345: applying numbered list to separated paragraphs skips blank lines', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>One</p><p></p><p>Two</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(2) as model.Element, 'end'),
				),
			);
		});

		editor.execute('numberedList');

		expect(editor.getData()).toBe('<ol><li>One</li><li>Two</li></ol>');
		await editor.destroy();
	});

	it('reverse row 29373 / tinymce#8820: applying a list to a heading preserves the heading block', async () => {
		const editor = await TestEditor.create();
		editor.setData('<h2>Title</h2>');
		const heading = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));

		editor.execute('bulletedList');

		expect(editor.getData()).toBe('<ul><li><h2>Title</h2></li></ul>');
		await editor.destroy();
	});

	it('disables list commands when an inline image widget is selected (#2958)', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Image]);
		editor.setData(`<p>Before</p><p><img src="${PNG}" alt="pixel"></p><p>After</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		const image = paragraph.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_INLINE);

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await Promise.resolve();

		expect(editor.model.selection.getSelectedElement()).toBe(image);
		expect(editor.commands.get('bulletedList')?.isEnabled).toBe(false);
		expect(editor.commands.get('numberedList')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('row 11162 / reference-editor#11351: dropping a block image into list paragraph inserts an inline image', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Image]);
		editor.setData('<ul><li><p>Alpha omega</p></li><li>Next</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const paragraph = item.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 5)));
		let prevented = false;
		const drop = {
			preventDefault: () => {
				prevented = true;
			},
			dataTransfer: {
				getData: (type: string) =>
					type === 'text/html' ? `<figure class="image"><img src="${PNG}" alt="pixel"></figure>` : '',
			},
		} as unknown as DragEvent;

		editor.editing.view.fire('drop', drop);

		expect(prevented).toBe(true);
		const inserted = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		);
		expect(inserted).toBeTruthy();
		expect(editor.getData()).toBe(
			`<ul><li><p>Alpha<img src="${PNG}" alt="pixel"> omega</p></li><li>Next</li></ul>`,
		);
		await editor.destroy();
	});

	it('row 11383 / reference-editor#11656: pasting multiline text into a list item keeps the document list intact', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Clipboard]);
		editor.setData('<ul><li>One</li><li>Two</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		editor.editing.view.fire('paste', createPlainPasteEvent(' alpha\nbeta'));

		expect(editor.getData()).toBe('<ul><li><p>One alpha</p><p>beta</p></li><li>Two</li></ul>');
		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		await editor.destroy();
	});

	it('row 11166 / reference-editor#11355: pasting a table into a list item keeps one list container', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Table]);
		editor.setData('<ol><li><p>Before</p></li><li>Next</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const paragraph = item.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.data.insertHtml('<table><tr><td><p>Cell</p></td></tr></table>');

		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		expect(editor.getData()).toBe(
			'<ol><li><p>Before</p><table><tr><td><p>Cell</p></td></tr></table></li><li>Next</li></ol>',
		);
		await editor.destroy();
	});

	it('row 11820 / reference-editor#12270: clipboard-pasting a copied table keeps it inside the target list item', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Table, Clipboard]);
		editor.setData(
			'<ol><li><p>Before</p><table><tr><td><p>Copied</p></td></tr></table></li><li><p>Target</p></li></ol>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const targetItem = list.getChild(1) as model.Element;
		const targetParagraph = targetItem.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(targetParagraph, 'end')));

		editor.editing.view.fire(
			'paste',
			createHtmlPasteEvent('<table><tr><td><p>Copied</p></td></tr></table>'),
		);

		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		expect(editor.getData()).toBe(
			'<ol><li><p>Before</p><table><tr><td><p>Copied</p></td></tr></table></li><li><p>Target</p><table><tr><td><p>Copied</p></td></tr></table></li></ol>',
		);
		await editor.destroy();
	});

	it('row 12178 / reference-editor#12755: pasting a single copied table into an empty list item keeps that item', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Table, Clipboard]);
		editor.setData(
			'<ol><li><table><tr><td><p>Copied</p></td></tr></table></li><li></li></ol>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const targetItem = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(targetItem, 0)));

		editor.editing.view.fire(
			'paste',
			createHtmlPasteEvent('<table><tr><td><p>Copied</p></td></tr></table>'),
		);

		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		expect(editor.getData()).toBe(
			'<ol><li><table><tr><td><p>Copied</p></td></tr></table></li><li><table><tr><td><p>Copied</p></td></tr></table></li></ol>',
		);
		await editor.destroy();
	});

	it('row 11190 / reference-editor#11384: pasting a table into a list inside a table cell preserves the cell content', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Table]);
		editor.setData('<table><tr><td><ol><li><p>Before</p></li><li>After</li></ol></td></tr></table>');
		const outerTable = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = outerTable.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const list = [...cell.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const firstItem = list.getChild(0) as model.Element;
		const paragraph = firstItem.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.data.insertHtml('<table><tr><td><p>Inserted</p></td></tr></table>');

		expect(editor.getData()).toBe(
			'<table><tr><td><p></p><ol><li><p>Before</p><table><tr><td><p>Inserted</p></td></tr></table></li><li>After</li></ol></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11158 / reference-editor#11346: Backspace removes a selected table inside a list item without deleting siblings', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Widget, List, Table]);
		editor.setData(
			'<ol><li><p>Before</p><table><tr><td><p>Cell</p></td></tr></table><p>After</p></li><li>Next</li></ol>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const table = [...item.getChildren()].find(
			child => child instanceof model.Element && child.name === 'table',
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ol><li><p>Before</p><p>After</p></li><li>Next</li></ol>');
		await editor.destroy();
	});

	it('row 11163 / reference-editor#11352: Delete removes a selected block image inside a list item without splitting the list', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Widget, List, Image]);
		editor.setData(
			`<ul><li><p>Before</p><figure class="image"><img src="${PNG}" alt=""></figure><p>After</p></li><li>Next</li></ul>`,
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const image = [...item.getChildren()].find(
			child => child instanceof model.Element && child.name === 'image',
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ul><li><p>Before</p><p>After</p></li><li>Next</li></ul>');
		await editor.destroy();
	});

	it('row 11164 / reference-editor#11353: Enter after a selected list widget inserts text space inside the same list item', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Widget, List, Image]);
		editor.setData(`<ul><li><figure class="image"><img src="${PNG}" alt=""></figure></li><li>Next</li></ul>`);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const image = item.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe(
			`<ul><li><figure class="image"><img src="${PNG}" alt=""></figure><p></p></li><li>Next</li></ul>`,
		);
		await editor.destroy();
	});

	it('splits a list item on Enter and exits an empty item on Backspace', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>AB</li></ul>');
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 1)));

		const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', enter);
		expect(editor.getData()).toBe('<ul><li>A</li><li>B</li></ul>');

		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(second));
			writer.setSelection(writer.createPositionAt(second, 0));
		});
		const backspace = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', backspace);
		expect(editor.getData()).toBe('<ul><li>A</li></ul><p></p>');
		await editor.destroy();
	});

	it('row 13442 / reference-editor#14757: Backspace at a first list item after a block quote does not merge into the quote', async () => {
		const { BlockQuote } = await import('../../block-quote/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, List]);
		editor.setData('<blockquote><p>test</p></blockquote><ul><li>test</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(1) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<blockquote><p>test</p></blockquote><p>test</p>');
		await editor.destroy();
	});

	it('row 12988 / reference-editor#14050: Delete removes an empty first bullet without throwing', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		const event = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true });

		expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 12236 / reference-editor#12837: Enter keeps list formatting after programmatic data insertion', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li></li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(item, 0));
			writer.insert(editor.data.toModel('Inserted'), editor.model.selection.getFirstPosition()!);
			writer.setSelection(writer.createPositionAt(item, 'end'));
		});

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ol><li>Inserted</li><li></li></ol>');
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(LIST_MODEL);
		await editor.destroy();
	});

	it('row 12173 / reference-editor#12748: deleting the last numbered list item keeps the previous item in the list', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>First</li><li>Second</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const lastItem = list.getChild(1) as model.Element;

		editor.model.change(writer => {
			writer.remove(writer.createRangeOn(lastItem));
			writer.setSelection(writer.createPositionAt(list.getChild(0) as model.Element, 'end'));
		});

		expect(editor.getData()).toBe('<ol><li>First</li></ol>');
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(LIST_MODEL);
		await editor.destroy();
	});

	it('row 11590 / reference-editor#11926: GBoard-style composing insertParagraph splits Japanese list items', async () => {
		for (const html of ['<ol><li>日本語</li></ol>', '<ul><li>日本語</li></ul>']) {
			const editor = await TestEditor.create();
			editor.setData(html);
			const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
			const item = list.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));

			const event = new InputEvent('beforeinput', {
				inputType: 'insertParagraph',
				cancelable: true,
				bubbles: true,
			});
			Object.defineProperty(event, 'isComposing', { configurable: true, value: true });
			editor.editing.view.fire('beforeinput', event);

			expect(event.defaultPrevented).toBe(true);
			expect((editor.model.getRoot('main')!.getChild(0) as model.Element).childCount).toBe(2);
			expect(editor.getData()).toMatch(/<li>日本語<\/li><li><\/li>/);
			await editor.destroy();
		}
	});

	it('row 10818 / reference-editor#10879: Enter splits list items and a second Enter exits an empty list item', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>OneTwo</li></ol>');
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 3)));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		expect(editor.getData()).toBe('<ol><li>One</li><li>Two</li></ol>');

		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(second));
			writer.setSelection(writer.createPositionAt(second, 0));
		});
		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		expect(editor.getData()).toBe('<ol><li>One</li></ol><p></p>');
		await editor.destroy();
	});

	it('row 14029 / reference-editor#15673: Safari IME Backspace can unwrap a list at the document start', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>Text</li></ul><p>After</p>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
		Object.defineProperty(event, 'isComposing', { configurable: true, value: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>Text</p><p>After</p>');
		await editor.destroy();
	});

	it('row 14031 / reference-editor#15677: iOS insertLineBreak escapes a trailing empty block from a multi-block list item', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li><p>Line</p><p></p></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const trailing = item.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(trailing, 0)));

		const event = new InputEvent('beforeinput', {
			inputType: 'insertLineBreak',
			cancelable: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'isComposing', { configurable: true, value: true });
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<ul><li><p>Line</p></li><li><p></p></li></ul>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe((list.getChild(1) as model.Element).getChild(0));
		await editor.destroy();
	});

	it('row 11263 / reference-editor#11485: double Enter exits a list item even after Shift+Enter inserted a hard break', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, HardBreak]);
		editor.setData('<ul><li>Line</li></ul>');
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }),
		);
		expect(editor.getData()).toBe('<ul><li>Line<br></li></ul>');

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		expect(editor.getData()).toBe('<ul><li>Line<br></li><li></li></ul>');

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		expect(editor.getData()).toBe('<ul><li>Line<br></li></ul><p></p>');
		await editor.destroy();
	});

	it('row 11296 / reference-editor#11539: Shift+Enter in an empty list item inserts a hard break without exiting the list', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, HardBreak]);
		editor.setData('<ul><li></li></ul>');
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<ul><li><br></li></ul>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(item);
		await editor.destroy();
	});

	it('row 10817 / reference-editor#10878: Backspace outdents nested list items and Delete merges the next item', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A<ul><li>B</li></ul></li><li>C</li></ul>');
		editor.editing.forceRender();
		const root = editor.model.getRoot('main')!;
		const list = root.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		const nestedList = [...first.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const nestedItem = nestedList.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedItem, 0)));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
		);
		expect(nestedItem.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(editor.getData()).toBe('<ul><li>A</li><li>B</li><li>C</li></ul>');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedItem, 'end')));
		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }),
		);
		expect(editor.getData()).toBe('<ul><li>A</li><li>BC</li></ul>');
		await editor.destroy();
	});

	it('clears inherited inline formatting when Enter exits a bold list item (#10706)', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, BoldEditing]);
		editor.setData('<ul><li></li></ul>');
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('bold');
		editor.model.change(writer => insertTextAtSelection(writer, editor.model.selection, 'hello'));
		expect(editor.getData()).toBe('<ul><li><strong>hello</strong></li></ul>');

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		editor.model.change(writer => insertTextAtSelection(writer, editor.model.selection, 'world'));

		expect(editor.getData()).toBe('<ul><li><strong>hello</strong></li></ul><p>world</p>');
		await editor.destroy();
	});

	it('removes an empty middle list item on Backspace (#11347)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>One</li><li></li><li>Three</li></ul>');
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const empty = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(empty, 0)));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ul><li>One</li><li>Three</li></ul>');
		expect(editor.model.selection.getFirstPosition()?.path).toEqual([0, 0, 3]);
		await editor.destroy();
	});

	it('exits a nested list after Enter creates a trailing empty paragraph', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>Level 1<ul><li>Level 2</li></ul></li></ul>');
		editor.editing.forceRender();
		const root = editor.model.getRoot('main')!;
		const outerList = root.getChild(0) as model.Element;
		const outerItem = outerList.getChild(0) as model.Element;
		const nestedList = [...outerItem.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const innerItem = nestedList.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(innerItem, 'end')));

		for (let i = 0; i < 3; i++) {
			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			);
		}

		expect(editor.getData()).toBe('<ul><li><p>Level 1</p><ul><li>Level 2</li></ul></li></ul><p></p>');
		await editor.destroy();
	});

	it('indents and outdents a selected list item with Tab and Shift+Tab', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A</li><li>B</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
		);
		expect(second.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(1);
		expect(editor.getData()).toBe('<ul><li>A<ul><li>B</li></ul></li></ul>');

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }),
		);
		expect(second.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(editor.getData()).toBe('<ul><li>A</li><li>B</li></ul>');
		await editor.destroy();
	});

	it('row 13229 / reference-editor#14434: Enter after a newly nested list item terminates without a post-fixer loop', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A<ul><li>B</li></ul></li></ul>');
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const nestedList = [...item.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const nestedItem = nestedList.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedItem, 'end')));
		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });

		expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<ul><li><p>A</p><ul><li>B</li><li></li></ul></li></ul>');
		await editor.destroy();
	});

	it('row 10819 / reference-editor#10880: Tab and Shift+Tab keep selected list content while changing list level', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li><li>Two</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 1)));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
		);
		expect(second.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(1);
		expect(editor.getData()).toBe('<ol><li>One<ol><li>Two</li></ol></li></ol>');

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }),
		);
		expect(second.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(editor.getData()).toBe('<ol><li>One</li><li>Two</li></ol>');
		await editor.destroy();
	});

	it('row 11753 / reference-editor#12179: nested numbered lists use alternating marker styles in editing view', async () => {
		const editor = await TestEditor.create();
		const data = '<ol><li><p>One</p><ol><li><p>Two</p><ol><li>Three</li></ol></li></ol></li></ol>';
		editor.setData(data);
		editor.editing.forceRender();
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewList = editor.editing.conversion.mapper.toViewElement(list)!;
		const nestedLists = collectOrderedLists(viewList);

		expect(nestedLists).toHaveLength(3);
		expect(nestedLists[0]!.getAttribute('style')).toBeUndefined();
		expect(nestedLists[1]!.getAttribute('style')).toBe('list-style-type: lower-latin');
		expect(nestedLists[2]!.getAttribute('style')).toBe('list-style-type: lower-roman');
		expect(editor.getData()).toBe(data);
		await editor.destroy();
	});

	it('registers bulleted and numbered list toolbar buttons', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('bulletedList')).toBe(true);
		expect(editor.ui.componentFactory.has('numberedList')).toBe(true);
		const button = editor.ui.componentFactory.create('bulletedList');
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Bulleted list');
		await editor.destroy();
	});
});
