// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List, LIST_INDENT_ATTRIBUTE, LIST_MODEL } from '@editor-clone/list';
import {
	DEFAULT_LIST_STYLE_VALUE,
	LIST_START_ATTRIBUTE,
	LIST_STYLE_ATTRIBUTE,
	ListProperties,
	normalizeListStart,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('ListStyleEditing', () => {
	it('extends list schema with a listStyle attribute', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.checkAttribute(new model.Element(LIST_MODEL), LIST_STYLE_ATTRIBUTE)).toBe(true);
		await editor.destroy();
	});

	it('round-trips ul and ol list-style-type declarations', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ul style="list-style-image:none;list-style-type:square"><li>A</li></ul><ol style="list-style-image:none;list-style-type:lower-roman"><li>One</li></ol>',
		);
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('square');
		expect((root.getChild(1) as model.Element).getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('lower-roman');
		expect(editor.getData()).toBe(
			'<ul style="list-style-image:none;list-style-type:square"><li>A</li></ul><ol style="list-style-image:none;list-style-type:lower-roman"><li>One</li></ol>',
		);
		await editor.destroy();
	});

	it('upcasts common list type attributes to marker styles', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol type="I"><li>One</li></ol><ul type="circle"><li>A</li></ul>');
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('upper-roman');
		expect((root.getChild(1) as model.Element).getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('circle');
		expect(editor.getData()).toBe(
			'<ol style="list-style-image:none;list-style-type:upper-roman"><li>One</li></ol><ul style="list-style-image:none;list-style-type:circle"><li>A</li></ul>',
		);
		await editor.destroy();
	});

	it('applies and clears marker styles through the command', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A</li><li>B</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		await Promise.resolve();

		editor.execute('listStyle', { value: 'square' });
		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('square');
		expect(editor.commands.get('listStyle')?.value).toBe('square');
		expect(editor.getData()).toBe('<ul style="list-style-image:none;list-style-type:square"><li>A</li><li>B</li></ul>');

		editor.execute('listStyle', { value: DEFAULT_LIST_STYLE_VALUE });
		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBeUndefined();
		expect(editor.getData()).toBe('<ul><li>A</li><li>B</li></ul>');
		await editor.destroy();
	});

	it('ignores marker styles that do not match the selected list type', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A</li></ul><ol><li>One</li></ol>');
		const root = editor.model.getRoot('main')!;
		const ul = root.getChild(0) as model.Element;
		const ulItem = ul.getChild(0) as model.Element;
		const ol = root.getChild(1) as model.Element;
		const olItem = ol.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(ulItem, 0)));
		editor.execute('listStyle', { value: 'decimal' });
		expect(ul.hasAttribute(LIST_STYLE_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).toContain('<ul><li>A</li></ul>');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(olItem, 0)));
		editor.execute('listStyle', { value: 'square' });
		expect(ol.hasAttribute(LIST_STYLE_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).toBe('<ul><li>A</li></ul><ol><li>One</li></ol>');

		await editor.destroy();
	});

	it('does not offer marker styles for checkbox-backed lists', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>Task</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setAttribute('todoListChecked', false, item);
			writer.setSelection(writer.createPositionAt(item, 0));
		});
		await Promise.resolve();

		const command = editor.commands.get('listStyle');
		command?.refresh();
		expect(command?.isEnabled).toBe(false);

		editor.execute('listStyle', { value: 'square' });
		expect(list.hasAttribute(LIST_STYLE_ATTRIBUTE)).toBe(false);
		await editor.destroy();
	});

	it('row 11202 / reference-editor#11398: command value reports native default marker styles for plain lists', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li></ol><ul><li>Bullet</li></ul>');
		const root = editor.model.getRoot('main')!;
		const numberedItem = (root.getChild(0) as model.Element).getChild(0) as model.Element;
		const bulletedItem = (root.getChild(1) as model.Element).getChild(0) as model.Element;
		const command = editor.commands.get('listStyle')!;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(numberedItem, 0)));
		command.refresh();
		expect(command.value).toBe('decimal');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(bulletedItem, 0)));
		command.refresh();
		expect(command.value).toBe('disc');
		await editor.destroy();
	});

	it('row 12323 / reference-editor#12983: converting a paragraph to a bulleted list keeps the native disc default', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Bullet</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('bulletedList');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const command = editor.commands.get('listStyle')!;
		command.refresh();
		expect(command.value).toBe('disc');
		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBeUndefined();
		expect(editor.getData()).toBe('<ul><li>Bullet</li></ul>');
		expect(editor.getData()).not.toContain('circle');
		await editor.destroy();
	});

	it('row 12443 / reference-editor#13137: list-style dropdown reports disc for a new default bulleted list', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Default bullet</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('bulletedList');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const select = dropdown.element!.querySelector<HTMLSelectElement>('select[aria-label="List style"]')!;
		const command = editor.commands.get('listStyle')!;
		command.refresh();

		expect(command.value).toBe('disc');
		expect(select.value).toBe('disc');
		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBeUndefined();
		expect(editor.getData()).toBe('<ul><li>Default bullet</li></ul>');
		dropdown.destroy();
		await editor.destroy();
	});

	it('row 14152 / reference-editor#15849: list-style dropdown is selected on first opening after document load', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul style="list-style-type:square"><li>Loaded</li></ul>');
		const listItem = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(listItem, 0)));

		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const select = dropdown.element!.querySelector<HTMLSelectElement>('select[aria-label="List style"]')!;

		expect(select.value).toBe('square');
		dropdown.destroy();
		await editor.destroy();
	});

	it('row 13349 / reference-editor#14613: attribute-based list styles are not masked by editing list classes', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>Styled</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('listStyle', { value: 'square' });
		editor.editing.forceRender();

		const viewList = editor.editing.mapper.toViewElement(list)!;
		expect(viewList.getAttribute('class')).toContain('editor-list');
		expect(viewList.getAttribute('style')).toBe('list-style-image:none;list-style-type:square');
		expect(editor.getData()).toBe('<ul style="list-style-image:none;list-style-type:square"><li>Styled</li></ul>');
		await editor.destroy();
	});

	it('row 13362 / reference-editor#14635: list style command can create markerless bulleted lists', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>No marker</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('listStyle', { value: 'none' });

		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('none');
		expect(editor.getData()).toBe('<ul style="list-style-image:none;list-style-type:none"><li>No marker</li></ul>');
		await editor.destroy();
	});

	it('leaves todo-list upcast to the checkbox-list feature even when marker styles are present', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul class="todo-list" style="list-style-type:square"><li>Task</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBeUndefined();
		await editor.destroy();
	});

	it('row 10787 / row 10788 / reference-editor#10839/#10840: registers a list style dropdown', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('listStyle')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		expect(dropdown.element?.querySelector('select[aria-label="List style"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 14347 / reference-editor#16192: loading List after ListProperties does not override the properties toolbar', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ListProperties, List]);

		expect(editor.ui.componentFactory.has('listStyle')).toBe(true);
		expect(editor.ui.componentFactory.has('listProperties')).toBe(true);
		expect(editor.ui.componentFactory.has('bulletedList')).toBe(true);
		expect(editor.ui.componentFactory.has('numberedList')).toBe(true);

		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		expect(dropdown.element?.querySelector('select[aria-label="List style"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 10804 / reference-editor#10862: list style dropdown options are configurable', async () => {
		const editor = await TestEditor.create({
			listProperties: {
				styles: [
					{ value: 'default', label: 'Default marker' },
					{ value: 'square', label: 'Square marker', group: 'bulleted' },
					{ value: 'upper-roman', label: 'Upper roman marker', group: 'numbered' },
				],
			},
		});
		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const options = [...dropdown.element!.querySelectorAll('option')].map(option => ({
			value: option.value,
			text: option.textContent,
		}));

		expect(options).toEqual([
			{ value: 'default', text: 'Default marker' },
			{ value: 'square', text: 'Square marker' },
			{ value: 'upper-roman', text: 'Upper roman marker' },
		]);
		dropdown.destroy();
		await editor.destroy();
	});

	it('row 15081 / reference-editor#17508: list style choices can be disabled with the public list.properties config', async () => {
		const editor = await TestEditor.create({
			list: {
				properties: {
					styles: false,
				},
			},
		});
		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const options = [...dropdown.element!.querySelectorAll('option')].map(option => option.value);

		expect(options).toEqual(['default']);
		dropdown.destroy();
		await editor.destroy();
	});

	it('row 15081 / reference-editor#17508: list style choices can be limited to a configured subset', async () => {
		const editor = await TestEditor.create({
			list: {
				properties: {
					styles: ['decimal', 'upper-roman'],
				},
			},
		});
		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const options = [...dropdown.element!.querySelectorAll('option')].map(option => ({
			value: option.value,
			text: option.textContent,
		}));

		expect(options).toEqual([
			{ value: 'default', text: 'Default' },
			{ value: 'decimal', text: 'Decimal' },
			{ value: 'upper-roman', text: 'Upper Roman' },
		]);
		dropdown.destroy();
		await editor.destroy();
	});

	it('row 15081 / reference-editor#17508: list style choices accept grouped bulleted and numbered config', async () => {
		const editor = await TestEditor.create({
			list: {
				properties: {
					styles: {
						bulleted: ['disc'],
						numbered: ['decimal', 'lower-roman', 'lower-alpha'],
					},
				},
			},
		});
		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const options = [...dropdown.element!.querySelectorAll('option')].map(option => ({
			value: option.value,
			text: option.textContent,
		}));

		expect(options).toEqual([
			{ value: 'default', text: 'Default' },
			{ value: 'disc', text: 'Disc' },
			{ value: 'decimal', text: 'Decimal' },
			{ value: 'lower-roman', text: 'Lower Roman' },
			{ value: 'lower-latin', text: 'Lower Latin' },
		]);
		dropdown.destroy();
		await editor.destroy();
	});

	it('row 15083 / reference-editor#17520: configured custom counter-style names can be applied to numbered lists', async () => {
		const editor = await TestEditor.create({
			list: {
				properties: {
					styles: {
						numbered: [{ value: 'cyrillic', label: 'Cyrillic' }],
					},
				},
			},
		});
		editor.setData('<ol><li>А</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const options = [...dropdown.element!.querySelectorAll('option')].map(option => ({
			value: option.value,
			text: option.textContent,
		}));
		editor.execute('listStyle', { value: 'cyrillic' });

		expect(options).toEqual([
			{ value: 'default', text: 'Default' },
			{ value: 'cyrillic', text: 'Cyrillic' },
		]);
		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('cyrillic');
		expect(editor.getData()).toBe('<ol style="list-style-image:none;list-style-type:cyrillic"><li>А</li></ol>');
		dropdown.destroy();
		await editor.destroy();
	});
});
describe('ListPropertiesEditing', () => {
	it('extends numbered lists with start and reversed attributes', async () => {
		const editor = await TestEditor.create();
		const list = new model.Element(LIST_MODEL);
		expect(editor.model.schema.checkAttribute(list, 'listStart')).toBe(true);
		expect(editor.model.schema.checkAttribute(list, 'listReversed')).toBe(true);
		await editor.destroy();
	});

	it('round-trips numbered list start and reversed attributes', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol start="3" reversed="reversed"><li>Three</li><li>Two</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.getAttribute('listStart')).toBe(3);
		expect(list.getAttribute('listReversed')).toBe(true);
		expect(editor.getData()).toBe('<ol start="3" reversed="reversed"><li>Three</li><li>Two</li></ol>');
		await editor.destroy();
	});

	it('row 11287 / reference-editor#11521: preserves pasted ordered-list start attributes', async () => {
		const editor = await TestEditor.create();

		editor.data.insertHtml("<ol start='50'><li>Coffee</li><li>Tea</li><li>Milk</li></ol>");

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.getAttribute('listStart')).toBe(50);
		expect(editor.getData()).toBe('<ol start="50"><li>Coffee</li><li>Tea</li><li>Milk</li></ol>');
		await editor.destroy();
	});

	it('row 14427 / reference-editor#16322: upcasts first ordered-list item value as the list start', async () => {
		const editor = await TestEditor.create();

		editor.setData('<ol><li value="12">Twelve</li><li>Thirteen</li></ol>');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.getAttribute(LIST_START_ATTRIBUTE)).toBe(12);
		expect(editor.getData()).toBe('<ol start="12"><li>Twelve</li><li>Thirteen</li></ol>');
		await editor.destroy();
	});

	it('row 12165 / reference-editor#12738: subsequent ordered lists keep their own style and start after Word-like paste', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<p style="margin-left: 24px">&nbsp;</p>' +
				'<ol style="list-style-type: decimal"><li><p>foobar</p></li></ol>' +
				'<ol style="list-style-type: lower-latin"><li><p>foobar</p></li><li><p>foobar</p></li></ol>' +
				'<ol start="2" style="list-style-type: decimal"><li><p>Decimal list item again</p></li><li><p>Decimal list item again</p></li></ol>' +
				'<ol style="list-style-type: lower-latin"><li><p>foobar</p></li><li><p>foobar</p></li></ol>',
		);

		const data = editor.getData();
		expect(data).toMatch(/<ol (?=[^>]*start="2")(?=[^>]*style="list-style-image:none;list-style-type:decimal")/);
		expect(data).toContain('<li><p>Decimal list item again</p></li>');
		expect(data).not.toContain(
			'<ol start="2" style="list-style-image:none;list-style-type:lower-latin"><li><p>Decimal list item again</p></li>',
		);
		await editor.destroy();
	});

	it('row 12199 / reference-editor#12785: nested ordered lists keep style aliases and remain editable', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<p>list-i</p>' +
				'<ol style="list-style-type: lower-roman;" class="list-i">' +
				'<li>Should be i</li>' +
				'<li>Should be ii<ol style="list-style-type: lower-alpha;" class="list-1"><li>Should be a</li></ol></li>' +
				'</ol>' +
				'<p>list-1</p>' +
				'<ol style="list-style-type: decimal;" class="list-1">' +
				'<li>Should be 1</li>' +
				'<li>Should be 2<ol style="list-style-type: lower-roman;"><li>Should be i</li></ol></li>' +
				'</ol>',
		);

		const root = editor.model.getRoot('main')!;
		const firstList = root.getChild(1) as model.Element;
		const firstNestedList = (firstList.getChild(1) as model.Element).getChild(1) as model.Element;
		const secondList = root.getChild(3) as model.Element;
		const secondNestedList = (secondList.getChild(1) as model.Element).getChild(1) as model.Element;
		expect(firstList.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('lower-roman');
		expect(firstNestedList.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('lower-latin');
		expect(secondList.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('decimal');
		expect(secondNestedList.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('lower-roman');

		const nestedItem = firstNestedList.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedItem, 0)));
		editor.commands.get('listStyle')?.refresh();
		expect(editor.commands.get('listStyle')?.isEnabled).toBe(true);
		expect(editor.commands.get('listStyle')?.value).toBe('lower-latin');

		editor.execute('listStyle', { value: 'upper-latin' });

		expect(firstList.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('lower-roman');
		expect(firstNestedList.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('upper-latin');
		expect(editor.getData()).toContain(
			'<ol style="list-style-image:none;list-style-type:lower-roman"><li>Should be i</li><li><p>Should be ii</p><ol style="list-style-image:none;list-style-type:upper-latin"><li>Should be a</li></ol></li></ol>',
		);
		expect(editor.getData()).toContain(
			'<ol style="list-style-image:none;list-style-type:decimal"><li>Should be 1</li><li><p>Should be 2</p><ol style="list-style-image:none;list-style-type:lower-roman"><li>Should be i</li></ol></li></ol>',
		);
		await editor.destroy();
	});

	it('row 12257 / reference-editor#12872: toggling list styles and properties updates without path errors', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li><li>Two</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstItem, 0)));

		expect(() => editor.execute('listStyle', { value: 'lower-roman' })).not.toThrow();
		expect(() => editor.execute('listProperties', { start: 3, reversed: true })).not.toThrow();
		expect(list.getAttribute(LIST_STYLE_ATTRIBUTE)).toBe('lower-roman');
		expect(list.getAttribute('listStart')).toBe(4);
		expect(list.getAttribute('listReversed')).toBe(true);
		editor.commands.get('listProperties')?.refresh();
		expect(editor.commands.get('listProperties')?.value).toEqual({ start: 3, reversed: true });

		expect(() => editor.execute('listStyle', { value: DEFAULT_LIST_STYLE_VALUE })).not.toThrow();
		expect(() => editor.execute('listProperties', { clearStart: true, reversed: false })).not.toThrow();
		expect(list.hasAttribute(LIST_STYLE_ATTRIBUTE)).toBe(false);
		expect(list.hasAttribute('listStart')).toBe(false);
		expect(list.hasAttribute('listReversed')).toBe(false);
		await editor.destroy();
	});

	it('row 12271 / reference-editor#12901: reverseList command supports toggle and forceValue', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol start="2"><li>A</li><li>B</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('reverseList');
		expect(list.getAttribute('listReversed')).toBe(true);
		expect(editor.getData()).toBe('<ol start="3" reversed="reversed"><li>A</li><li>B</li></ol>');

		editor.execute('reverseList', { forceValue: false });
		expect(list.hasAttribute('listReversed')).toBe(false);
		expect(editor.getData()).toBe('<ol start="2"><li>A</li><li>B</li></ol>');
		await editor.destroy();
	});

	it('applies clears and ignores numbered-list properties through the command', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li></ol><ul><li>A</li></ul>');
		const root = editor.model.getRoot('main')!;
		const ol = root.getChild(0) as model.Element;
		const olItem = ol.getChild(0) as model.Element;
		const ul = root.getChild(1) as model.Element;
		const ulItem = ul.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(olItem, 'end')));
		editor.commands.get('listProperties')?.refresh();
		editor.execute('listProperties', { start: 5, reversed: true });
		expect(ol.getAttribute('listStart')).toBe(5);
		expect(ol.getAttribute('listReversed')).toBe(true);
		expect(editor.getData()).toBe('<ol start="5" reversed="reversed"><li>One</li></ol><ul><li>A</li></ul>');

		editor.execute('listProperties', { clearStart: true, reversed: false });
		expect(ol.hasAttribute('listStart')).toBe(false);
		expect(ol.hasAttribute('listReversed')).toBe(false);

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(ulItem, 'end')));
		editor.commands.get('listProperties')?.refresh();
		editor.execute('listProperties', { start: 9, reversed: true });
		expect(ul.hasAttribute('listStart')).toBe(false);
		expect(ul.hasAttribute('listReversed')).toBe(false);
		await editor.destroy();
	});

	it('row 10677 / reference-editor#10673: start and reversed editing round-trip from command to data', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li><li>Two</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstItem, 0)));
		editor.commands.get('listProperties')?.refresh();
		editor.execute('listProperties', { start: 7, reversed: true });

		expect(list.getAttribute('listStart')).toBe(8);
		expect(list.getAttribute('listReversed')).toBe(true);
		expect(editor.getData()).toBe('<ol start="8" reversed="reversed"><li>One</li><li>Two</li></ol>');

		editor.execute('listProperties', { clearStart: true, reversed: false });
		expect(editor.getData()).toBe('<ol><li>One</li><li>Two</li></ol>');
		await editor.destroy();
	});

	it('row 11607 / reference-editor#11952: list start accepts marker values matching the selected list style', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ol style="list-style-type:upper-roman"><li>One</li></ol>' +
				'<ol style="list-style-type:upper-latin"><li>Alpha</li></ol>',
		);
		const root = editor.model.getRoot('main')!;
		const roman = root.getChild(0) as model.Element;
		const romanItem = roman.getChild(0) as model.Element;
		const latin = root.getChild(1) as model.Element;
		const latinItem = latin.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(romanItem, 0)));
		editor.commands.get('listProperties')?.refresh();
		editor.execute('listProperties', { start: 'III' });
		expect(roman.getAttribute('listStart')).toBe(3);

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(latinItem, 0)));
		editor.commands.get('listProperties')?.refresh();
		editor.execute('listProperties', { start: 'C' });
		expect(latin.getAttribute('listStart')).toBe(3);
		expect(editor.getData()).toBe(
			'<ol style="list-style-image:none;list-style-type:upper-roman" start="3"><li>One</li></ol>' +
				'<ol style="list-style-image:none;list-style-type:upper-latin" start="3"><li>Alpha</li></ol>',
		);
		await editor.destroy();
	});

	it('row 11607 / reference-editor#11952: list properties dialog lets styled marker starts reach the command', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol style="list-style-type:upper-roman"><li>One</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('listProperties')?.refresh();

		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();
		dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="List properties"]')?.click();
		const input = dialog.element?.querySelector<HTMLInputElement>('input[aria-label="List start number"]')!;
		input.value = 'III';
		dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="Apply list properties"]')?.click();

		expect(list.getAttribute('listStart')).toBe(3);
		expect(editor.getData()).toBe('<ol style="list-style-image:none;list-style-type:upper-roman" start="3"><li>One</li></ol>');
		dialog.destroy();
		await editor.destroy();
	});


	it('row 12228 / reference-editor#12827: ordered lists can start from zero', async () => {
		expect(normalizeListStart(0)).toBe(0);
		expect(normalizeListStart('0')).toBe(0);

		const editor = await TestEditor.create();
		editor.setData('<ol start="0"><li>Zero</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.getAttribute('listStart')).toBe(0);
		expect(editor.getData()).toBe('<ol start="0"><li>Zero</li></ol>');

		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('listProperties')?.refresh();
		editor.execute('listProperties', { start: 0 });
		expect(list.getAttribute('listStart')).toBe(0);
		expect(editor.getData()).toBe('<ol start="0"><li>Zero</li></ol>');
		await editor.destroy();
	});

	it('row 11074 / reference-editor#11074: rejects fractional, non-numeric, and overflowing list start values', () => {
		expect(normalizeListStart('1.5')).toBeNull();
		expect(normalizeListStart('abc')).toBeNull();
		expect(normalizeListStart(10_000)).toBeNull();
		expect(normalizeListStart(Number.MAX_SAFE_INTEGER)).toBeNull();
		expect(normalizeListStart('42')).toBe(42);
	});

	it('row 11074 / reference-editor#11074: list properties dialog blocks invalid start values instead of silently truncating', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('listProperties')?.refresh();

		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();
		const button = dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="List properties"]')!;
		button.click();
		const input = dialog.element?.querySelector<HTMLInputElement>('input[aria-label="List start number"]')!;
		input.value = '1.5';
		dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="Apply list properties"]')?.click();

		const alert = dialog.element?.querySelector<HTMLElement>('[role="alert"]')!;
		expect(alert.hidden).toBe(false);
		expect(alert.textContent).toContain('whole number');
		expect(editor.getData()).toBe('<ol><li>One</li></ol>');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 13561 / reference-editor#14939: decimal list start dialog rejects exponent-like e input instead of applying silently', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('listProperties')?.refresh();
		editor.commands.get('listStyle')?.refresh();

		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();
		const button = dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="List properties"]')!;
		button.click();
		const input = dialog.element?.querySelector<HTMLInputElement>('input[aria-label="List start number"]')!;
		input.value = 'e';
		dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="Apply list properties"]')?.click();

		const alert = dialog.element?.querySelector<HTMLElement>('[role="alert"]')!;
		expect(alert.hidden).toBe(false);
		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect(list.hasAttribute('listStart')).toBe(false);
		expect(editor.getData()).toBe('<ol><li>One</li></ol>');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 11168 / reference-editor#11357: indenting a numbered item resets generated nested-list properties', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ol start="5" reversed="reversed" style="list-style-type:upper-roman"><li>One</li><li>Two</li></ol>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
		);

		expect(second.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(1);
		expect(editor.getData()).toBe(
			'<ol style="list-style-image:none;list-style-type:upper-roman" start="5" reversed="reversed"><li>One<ol><li>Two</li></ol></li></ol>',
		);
		await editor.destroy();
	});

	it('row 11211 / reference-editor#11408: toggling end items off and back on preserves numbered-list start and reversed state', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ol start="5" reversed="reversed"><li>Five</li><li>Four</li><li>Three</li><li>Two</li><li>One</li></ol>',
		);
		const root = editor.model.getRoot('main')!;
		const list = root.getChild(0) as model.Element;
		const fourth = list.getChild(3) as model.Element;
		const fifth = list.getChild(4) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(fourth, 0), writer.createPositionAt(fifth, 'end')),
			);
		});

		editor.execute('numberedList');
		expect(editor.getData()).toBe(
			'<ol start="5" reversed="reversed"><li>Five</li><li>Four</li><li>Three</li></ol><p>Two</p><p>One</p>',
		);

		editor.execute('numberedList');
		expect(editor.getData()).toBe(
			'<ol start="5" reversed="reversed"><li>Five</li><li>Four</li><li>Three</li><li>Two</li><li>One</li></ol>',
		);
		await editor.destroy();
	});

	it('row 11081 / reference-editor#11081: reversed list start is converted to a non-negative browser start value', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li><li>Two</li><li>Three</li><li>Four</li><li>Five</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstItem, 0)));
		editor.commands.get('listProperties')?.refresh();
		editor.execute('listProperties', { start: 2, reversed: true });
		editor.commands.get('listProperties')?.refresh();

		expect(list.getAttribute('listStart')).toBe(6);
		expect(editor.commands.get('listProperties')?.value).toEqual({ start: 2, reversed: true });
		expect(editor.getData()).toBe(
			'<ol start="6" reversed="reversed"><li>One</li><li>Two</li><li>Three</li><li>Four</li><li>Five</li></ol>',
		);

		editor.execute('listProperties', { reversed: false });
		editor.commands.get('listProperties')?.refresh();

		expect(list.getAttribute('listStart')).toBe(2);
		expect(editor.getData()).toBe(
			'<ol start="2"><li>One</li><li>Two</li><li>Three</li><li>Four</li><li>Five</li></ol>',
		);
		await editor.destroy();
	});

	it('row 12384 / reference-editor#13050: reversed numbered lists starting at 1 stay reversed', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol start="1" reversed="reversed"><li>One</li><li>Zero</li><li>Minus one</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstItem, 0)));
		editor.commands.get('listProperties')?.refresh();

		expect(list.getAttribute('listStart')).toBe(1);
		expect(list.getAttribute('listReversed')).toBe(true);
		expect(editor.commands.get('listProperties')?.value).toEqual({ start: 1, reversed: true });
		expect(editor.getData()).toBe(
			'<ol start="1" reversed="reversed"><li>One</li><li>Zero</li><li>Minus one</li></ol>',
		);
		await editor.destroy();
	});

	it('registers a compact list properties dialog', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('listProperties')).toBe(true);
		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();
		expect(dialog.element?.querySelector('button[aria-label="List properties"]')).toBeTruthy();
		expect(dialog.element?.querySelector('input[aria-label="List start number"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 11955 / reference-editor#12465: list properties toolbar control has an aria-label', async () => {
		const editor = await TestEditor.create();
		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();

		const button = dialog.element?.querySelector<HTMLButtonElement>('button.ck-button');
		expect(button?.getAttribute('aria-label')).toBe('List properties');

		dialog.destroy();
		await editor.destroy();
	});

	it('row 10816 / reference-editor#10877: exposes start and reversed controls in the list properties UI', async () => {
		const editor = await TestEditor.create();
		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();

		expect(dialog.element?.querySelector('input[aria-label="List start number"]')).toBeTruthy();
		expect(dialog.element?.querySelector('input[aria-label="Reversed list"]')).toBeTruthy();
		expect(dialog.element?.querySelector('button[aria-label="Apply list properties"]')).toBeTruthy();
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12226 / reference-editor#12825: list properties start control keeps focus ring clear of its label', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('listProperties')?.refresh();

		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();
		dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="List properties"]')?.click();

		const panel = dialog.element?.querySelector<HTMLElement>('.ck-list-properties-dialog__panel')!;
		const labels = [...panel.querySelectorAll('label')].map(label => label.textContent);
		const input = panel.querySelector<HTMLInputElement>('input[aria-label="List start number"]')!;

		expect(labels).toContain('Start at');
		expect(panel.style.columnGap).toBe('0.75rem');
		expect(input.style.outlineOffset).toBe('2px');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 10937 / reference-editor#11038: numbered-only properties UI is disabled instead of opening empty controls on bulleted lists', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>Bullet</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('listProperties')?.refresh();

		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();
		const button = dialog.element?.querySelector(
			'button[aria-label="List properties"]',
		) as HTMLButtonElement | null;

		expect(editor.commands.get('listProperties')?.isEnabled).toBe(false);
		expect(button?.disabled).toBe(true);
		expect(button?.getAttribute('aria-disabled')).toBe('true');
		button?.click();
		expect(
			dialog.element?.querySelector('.ck-list-properties-dialog__panel')?.getAttribute('hidden'),
		).not.toBeNull();
		dialog.destroy();
		await editor.destroy();
	});

	it('row 11869 / reference-editor#12337: opening list properties on an unstyled ordered list does not throw', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('listProperties')?.refresh();

		const dialog = editor.ui.componentFactory.create('listProperties');
		dialog.render();
		const button = dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="List properties"]')!;

		expect(() => button.click()).not.toThrow();
		expect(dialog.element?.querySelector('.ck-list-properties-dialog__panel')?.getAttribute('hidden')).toBeNull();
		expect(dialog.element?.querySelector<HTMLInputElement>('input[aria-label="List start number"]')?.value).toBe('');
		expect(dialog.element?.querySelector<HTMLInputElement>('input[aria-label="Reversed list"]')?.checked).toBe(false);
		dialog.destroy();
		await editor.destroy();
	});
});
