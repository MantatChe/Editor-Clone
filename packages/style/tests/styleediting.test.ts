// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Heading } from '@editor-clone/heading';
import { Paragraph } from '@editor-clone/paragraph';
import { BlockQuote } from '../../block-quote/src/index.js';
import { CodeBlock } from '../../code-block/src/index.js';
import { Enter } from '../../enter/src/index.js';
import { List } from '../../list/src/index.js';
import { Table } from '../../table/src/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { HTML_CLASSES_ATTRIBUTE, Style } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('StyleEditing', () => {
	it('allows shared htmlClasses on block elements for future GHS interop', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.checkAttribute(new model.Element('paragraph'), HTML_CLASSES_ATTRIBUTE)).toBe(true);
		expect(editor.model.schema.checkAttribute(new model.Element('heading2'), HTML_CLASSES_ATTRIBUTE)).toBe(true);
		await editor.destroy();
	});

	it('applies a configured named style to the selected block and downcasts classes', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'lead', element: 'p', classes: ['lead', 'is-large'], label: 'Lead' }] },
		});
		editor.setData('<p>Hello</p>');
		editor.editing.forceRender();
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('style', { value: 'lead' });

		expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('lead is-large');
		expect(editor.commands.get('style')?.value).toBe('lead');
		expect(editor.getData()).toBe('<p class="lead is-large">Hello</p>');
		const viewParagraph = editor.editing.conversion.mapper.toViewElement(paragraph);
		expect(viewParagraph?.getAttribute('class')).toContain('lead');
		expect(viewParagraph?.getAttribute('class')).toContain('editor-paragraph');
		await editor.destroy();
	});

	it('toggles the active named style off without removing unrelated classes', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead' }] },
		});
		editor.setData('<p class="lead external">Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.commands.get('style')?.refresh();

		editor.execute('style', { value: 'lead' });

		expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('external');
		expect(editor.getData()).toBe('<p class="external">Hello</p>');
		await editor.destroy();
	});

	it('Default removes only configured named-style classes from selected blocks', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead' }] },
		});
		editor.setData('<p class="lead external">Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('style', { value: 'default' });

		expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('external');
		expect(editor.getData()).toBe('<p class="external">Hello</p>');
		await editor.destroy();
	});

	it('replaces sibling named styles for the same element but preserves unknown classes', async () => {
		const editor = await TestEditor.create({
			style: {
				definitions: [
					{ name: 'lead', element: 'p', classes: 'lead' },
					{ name: 'callout', element: 'p', classes: ['callout', 'callout-info'] },
				],
			},
		});
		editor.setData('<p class="lead external">Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('style', { value: 'callout' });

		expect(editor.getData()).toBe('<p class="external callout callout-info">Hello</p>');
		await editor.destroy();
	});

	it('row 11451 / reference-editor#11748: toggling an overlapping style preserves shared classes used by another active style', async () => {
		const editor = await TestEditor.create({
			style: {
				definitions: [
					{ name: 'code-bright', element: 'p', classes: ['fancy-code', 'fancy-code-bright'] },
					{ name: 'code-dark', element: 'p', classes: ['fancy-code', 'fancy-code-dark'] },
				],
			},
		});
		editor.setData('<p class="external fancy-code fancy-code-bright fancy-code-dark">Code</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.commands.get('style')?.refresh();

		editor.execute('style', { value: 'code-bright' });

		expect(editor.getData()).toBe('<p class="external fancy-code fancy-code-dark">Code</p>');
		await editor.destroy();
	});

	it('row 12983 / reference-editor#14042: applying overlapping code styles in order replaces the previous variant', async () => {
		const editor = await TestEditor.create({
			style: {
				definitions: [
					{ name: 'code-bright', element: 'p', classes: ['fancy-code', 'fancy-code-bright'] },
					{ name: 'code-dark', element: 'p', classes: ['fancy-code', 'fancy-code-dark'] },
				],
			},
		});
		editor.setData('<p>Code</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('style', { value: 'code-bright' });
		editor.commands.get('style')?.refresh();
		editor.execute('style', { value: 'code-dark' });

		expect(editor.getData()).toBe('<p class="fancy-code fancy-code-dark">Code</p>');
		expect(editor.getData()).not.toContain('fancy-code-bright');
		await editor.destroy();
	});

	it('applies styles to every selected matching block only', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead' }] },
		});
		editor.setData('<p>A</p><h2>B</h2><p>C</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(2) as model.Element, 'end'),
				),
			);
		});

		editor.execute('style', { value: 'lead' });

		expect(editor.getData()).toBe('<p class="lead">A</p><h2>B</h2><p class="lead">C</p>');
		await editor.destroy();
	});

	it('row 11927 / reference-editor#12417: applies paragraph styles inside selected container blocks', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead' }] },
			},
			[Paragraph, Heading, BlockQuote, Style],
		);
		editor.setData('<p>Before</p><blockquote><p>A</p><p>B</p></blockquote><p>After</p>');
		const root = editor.model.getRoot('main')!;
		const before = root.getChild(0) as model.Element;
		const after = root.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(before, 0), writer.createPositionAt(after, 'end')),
			);
		});

		editor.execute('style', { value: 'lead' });

		expect(editor.getData()).toBe(
			'<p class="lead">Before</p><blockquote><p class="lead">A</p><p class="lead">B</p></blockquote><p class="lead">After</p>',
		);
		await editor.destroy();
	});

	it('row 11942 / reference-editor#12441: applies a configured block style to a selected table', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'striped-table', element: 'table', classes: 'striped-table' }] },
			},
			[Paragraph, Heading, Table, Style],
		);
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionBefore(table), writer.createPositionAfter(table)));
		});

		editor.execute('style', { value: 'striped-table' });

		expect(editor.getData()).toBe('<table class="striped-table"><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 12495 / reference-editor#13208: table classes can be toggled off without crashing', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'striped-table', element: 'table', classes: 'striped-table' }] },
			},
			[Paragraph, Heading, Table, Style],
		);
		editor.setData('<table class="external striped-table"><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionBefore(table), writer.createPositionAfter(table)));
		});
		editor.commands.get('style')?.refresh();

		expect(() => editor.execute('style', { value: 'striped-table' })).not.toThrow();

		expect(editor.getData()).toBe('<table class="external"><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 13018 / reference-editor#14113: thead styles stay disabled for a table without heading rows', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'table-heading', element: 'thead', classes: 'table-heading' }] },
			},
			[Paragraph, Heading, Table, Style],
		);
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(table));
		});
		editor.commands.get('style')?.refresh();

		expect(editor.commands.get('style')?.isEnabled).toBe(false);
		expect(() => editor.execute('style', { value: 'table-heading' })).not.toThrow();
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 12476 / reference-editor#13183: raw GHS classes do not leak into following styled blocks', async () => {
		const editor = await TestEditor.create(
			{
				style: {
					definitions: [{ name: 'info-box', label: 'Info box', element: 'p', classes: ['ck-info-box'] }],
				},
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Heading, Style, GeneralHtmlSupport],
		);
		editor.setData('<div class="button-wrapper"><input type="button" value="test"></div>');
		editor.model.change(writer => {
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, editor.model.getRoot('main')!);
			writer.insertText('After', {}, paragraph, 0);
		});
		const paragraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.commands.get('style')?.refresh();

		expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBeUndefined();
		expect(editor.commands.get('style')?.isEnabled).toBe(true);
		expect(editor.getData()).toBe(
			'<div class="button-wrapper"><input type="button" value="test"></div><p>After</p>',
		);

		editor.execute('style', { value: 'info-box' });

		expect(editor.getData()).toBe(
			'<div class="button-wrapper"><input type="button" value="test"></div><p class="ck-info-box">After</p>',
		);
		expect(editor.getData()).not.toContain('<p class="button-wrapper');
		await editor.destroy();
	});

	it('row 12574 / reference-editor#13341: applies configured div styles to a GHS-preserved div', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
				style: {
					definitions: [
						{ name: 'message-success', element: 'div', classes: ['alert', 'alert-success'] },
						{ name: 'message-info', element: 'div', classes: ['info-boxalert', 'alert-info'] },
					],
				},
			},
			[Paragraph, Heading, Style, GeneralHtmlSupport],
		);
		editor.setData('<div>Test</div>');
		const div = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(div));
		});

		editor.execute('style', { value: 'message-success' });

		expect(editor.getData()).toBe('<div class="alert alert-success">Test</div>');
		await editor.destroy();
	});

	it('row 11324 / reference-editor#11578: does not retain a heading style on the new paragraph after Enter', async () => {
		const editor = await TestEditor.create(
			{
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
					],
				},
				style: { definitions: [{ name: 'large-heading', element: 'h1', classes: 'large-heading' }] },
			},
			[Paragraph, Heading, Style, Enter],
		);
		editor.setData('<h1 class="large-heading">Title</h1>');
		const heading = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));

		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<h1 class="large-heading">Title</h1><p></p>');
		await editor.destroy();
	});

	it('row 11327 / reference-editor#11581: disables the style command inside code blocks', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, Style, CodeBlock]);
		editor.setData('<pre><code class="language-plaintext">const x = 1;</code></pre>');
		const codeBlock = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(codeBlock, 'end')));
		editor.commands.get('style')?.refresh();

		expect(editor.commands.get('style')?.isEnabled).toBe(false);
		editor.execute('style', { value: 'lead' });
		expect(editor.getData()).toBe('<pre><code class="language-plaintext">const x = 1;</code></pre>');
		await editor.destroy();
	});

	it('row 11335 / reference-editor#11589: initializes Style and DocumentList-compatible lists together without crashing', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead' }] },
			},
			[Paragraph, Heading, Style, List],
		);

		expect(() => editor.setData('<ul><li><p>Item</p></li></ul>')).not.toThrow();
		expect(editor.getData()).toBe('<ul><li><p>Item</p></li></ul>');
		await editor.destroy();
	});

	it('row 13074 / reference-editor#14200: applies configured styles to ul list containers', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'fancy-list', element: 'ul', classes: 'fancy-list' }] },
			},
			[Paragraph, Heading, List, Style],
		);
		editor.setData('<ul><li>Item</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));

		editor.execute('style', { value: 'fancy-list' });

		expect(list.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('fancy-list');
		expect(editor.getData()).toBe('<ul class="fancy-list"><li>Item</li></ul>');
		await editor.destroy();
	});

	it('row 13168 / reference-editor#14349: Enter between styled list items preserves both list styles', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'fancy-list', element: 'ul', classes: 'fancy-list' }] },
			},
			[Paragraph, Heading, List, Style, Enter],
		);
		editor.setData('<ul><li>One</li><li>Two</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstItem, 'end')));

		editor.execute('style', { value: 'fancy-list' });
		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe(
			'<ul class="fancy-list"><li>One</li></ul><p></p><ul class="fancy-list"><li>Two</li></ul>',
		);
		await editor.destroy();
	});

	it('row 13165 / reference-editor#14346: deleting an earlier list does not remove style from a later list', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'fancy-list', element: 'ul', classes: 'fancy-list' }] },
			},
			[Paragraph, Heading, List, Style],
		);
		editor.setData('<ul><li>First</li></ul><p></p><ul><li>Second</li></ul>');
		const root = editor.model.getRoot('main')!;
		const secondList = root.getChild(2) as model.Element;
		const secondItem = secondList.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(secondItem, 'end')));
		editor.execute('style', { value: 'fancy-list' });

		editor.model.change(writer => writer.remove(writer.createRangeOn(root.getChild(0) as model.Element)));

		expect(editor.getData()).toBe('<p></p><ul class="fancy-list"><li>Second</li></ul>');
		await editor.destroy();
	});

	it('row 13081 / reference-editor#14216: changing a styled ul into an ol clears the ul-only style', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'fancy-list', element: 'ul', classes: 'fancy-list' }] },
			},
			[Paragraph, Heading, List, Style],
		);
		editor.setData('<ul><li>Item</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));
		editor.execute('style', { value: 'fancy-list' });

		editor.execute('numberedList');

		expect(list.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBeUndefined();
		expect(editor.getData()).toBe('<ol><li>Item</li></ol>');
		expect(editor.getData()).not.toContain('fancy-list');
		await editor.destroy();
	});

	it('row 11743 / reference-editor#12158: applies a block style inside a non-limit container', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead' }] },
			},
			[Paragraph, Heading, BlockQuote, Style],
		);
		editor.setData('<blockquote><p>Nested paragraph</p></blockquote>');
		const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const paragraph = quote.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('style', { value: 'lead' });

		expect(editor.getData()).toBe('<blockquote><p class="lead">Nested paragraph</p></blockquote>');
		await editor.destroy();
	});

	it('upcasts configured classes into htmlClasses', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead' }] },
		});
		editor.setData('<p class="lead external">Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('lead external');
		expect(editor.getData()).toBe('<p class="lead external">Hello</p>');
		await editor.destroy();
	});

	it('registers a Style dropdown bound to the command', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead', label: 'Lead paragraph' }] },
		});
		expect(editor.ui.componentFactory.has('style')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('style');
		dropdown.render();
		const select = dropdown.element?.querySelector('select[aria-label="Style"]') as HTMLSelectElement | null;
		expect(select).toBeTruthy();
		expect([...select!.options].map(option => option.value)).toEqual(['default', 'lead']);
		expect(select!.options[1]!.textContent).toBe('Lead paragraph');
		await editor.destroy();
	});

	it('row 15111 / reference-editor#17594: style dropdown stays usable when only block styles are configured', async () => {
		const editor = await TestEditor.create({
			style: {
				definitions: [
					{ name: 'red-heading', element: 'h2', classes: ['red-heading'] },
					{ name: 'vibrant-code', element: 'pre', classes: ['vibrant-code'] },
				],
			},
		});
		editor.setData('<h2>Heading</h2>');
		const heading = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));
		editor.commands.get('style')?.refresh();
		const dropdown = editor.ui.componentFactory.create('style');
		dropdown.render();
		const select = dropdown.element?.querySelector('select[aria-label="Style"]') as HTMLSelectElement | null;

		expect(editor.commands.get('style')?.isEnabled).toBe(true);
		expect(select).toBeTruthy();
		expect(select!.disabled).toBe(false);
		expect([...select!.options].map(option => option.value)).toEqual([
			'default',
			'red-heading',
			'vibrant-code',
		]);
		await editor.destroy();
	});

	it('row 11726 / reference-editor#12125: returns focus to the editable after using the styles dropdown', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'lead', element: 'p', classes: 'lead', label: 'Lead paragraph' }] },
		});
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		const dropdown = editor.ui.componentFactory.create('style');
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		const select = dropdown.element?.querySelector('select[aria-label="Style"]') as HTMLSelectElement | null;
		expect(select).toBeTruthy();

		select!.focus();
		expect(document.activeElement).toBe(select);
		select!.value = 'lead';
		select!.dispatchEvent(new Event('change', { bubbles: true }));

		expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('lead');
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		dropdown.element?.remove();
		await editor.destroy();
	});
});
