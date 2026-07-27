// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Heading } from '@editor-clone/heading';
import { CodeBlock } from '@editor-clone/code-block';
import { TestEditor, Indent } from './_helpers.js';
import { List, LIST_INDENT_ATTRIBUTE } from '../../list/src/index.js';
import { Table, TABLE } from '../../table/src/index.js';

describe('IndentEditing', () => {
	it('allows the indent attribute on paragraphs and headings only', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.checkAttribute(new model.Element('paragraph'), 'indent')).toBe(true);
		expect(editor.model.schema.checkAttribute(new model.Element('heading2'), 'indent')).toBe(true);
		expect(editor.model.schema.checkAttribute(new model.Element('codeBlock'), 'indent')).toBe(false);
		await editor.destroy();
	});

	it('increases the current paragraph indent and downcasts margin-left', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		editor.editing.forceRender();
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('indent');

		expect(paragraph.getAttribute('indent')).toBe(1);
		expect(editor.getData()).toBe('<p style="margin-left:40px">Hello</p>');
		const viewParagraph = editor.editing.conversion.mapper.toViewElement(paragraph);
		expect(viewParagraph?.getAttribute('style')).toBe('margin-left:40px');
		await editor.destroy();
	});

	it('decreases indent and removes the attribute at zero', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="margin-left:40px">Hello</p>');
		editor.editing.forceRender();
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.commands.get('outdent')?.refresh();

		editor.execute('outdent');

		expect(paragraph.hasAttribute('indent')).toBe(false);
		expect(editor.getData()).toBe('<p>Hello</p>');
		await editor.destroy();
	});

	it('row 11547 / reference-editor#11865: configured Tab inserts spaces instead of moving focus', async () => {
		const editor = await TestEditor.create({ indent: { indentOnTab: true, tabSpaces: 4 } }, [Paragraph, Indent]);
		editor.setData('<p>a</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		expect(editor.keystrokes.press(event)).toBe(true);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>a    </p>');
		await editor.destroy();
	});

	it('indents all selected sibling paragraphs and headings', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p><h2>B</h2><pre><code>C</code></pre>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(2) as model.Element, 'end'),
				),
			);
		});

		editor.execute('indent');

		expect(editor.getData()).toBe(
			'<p style="margin-left:40px">A</p><h2 style="margin-left:40px">B</h2><pre><code class="language-plaintext">C</code></pre>',
		);
		await editor.destroy();
	});

	it('row 12167 / reference-editor#12741: custom heading.options do not remove default indentable blocks', async () => {
		const editor = await TestEditor.create({
			heading: {
				options: [{ model: 'heading1', view: 'h1', title: 'Heading' }],
			},
		});
		editor.setData('<p>Paragraph</p><h1>Heading</h1>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		const heading = root.getChild(1) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.commands.get('indent')?.refresh();
		expect(editor.commands.get('indent')?.isEnabled).toBe(true);
		editor.execute('indent');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));
		editor.commands.get('indent')?.refresh();
		expect(editor.commands.get('indent')?.isEnabled).toBe(true);
		editor.execute('indent');

		expect(editor.getData()).toBe(
			'<p style="margin-left:40px">Paragraph</p><h1 style="margin-left:40px">Heading</h1>',
		);
		await editor.destroy();
	});

	it('row 6582 / reference-editor#2347: indenting a paragraph plus the first list item does not indent that first item', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, CodeBlock, List, Indent]);
		editor.setData('<p>test</p><ol><li>test</li></ol>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		const list = root.getChild(1) as model.Element;
		const firstItem = list.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(firstItem, 'end')),
			);
		});

		editor.execute('indent');

		expect(paragraph.getAttribute('indent')).toBe(1);
		expect(firstItem.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(editor.getData()).toBe('<p style="margin-left:40px">test</p><ol><li>test</li></ol>');
		await editor.destroy();
	});

	it('row 10836 / reference-editor#10901: toolbar indent/outdent commands manipulate nested list item level', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, CodeBlock, List, Indent]);
		editor.setData('<ul><li>Parent</li><li>Child</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const child = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(child, 'end')));

		editor.execute('indent');

		expect(child.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(1);
		expect(editor.getData()).toBe('<ul><li>Parent<ul><li>Child</li></ul></li></ul>');

		editor.execute('outdent');

		expect(child.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(editor.getData()).toBe('<ul><li>Parent</li><li>Child</li></ul>');
		await editor.destroy();
	});

	it('row 11205 / reference-editor#11401: converting an indented paragraph to a list clears block indent from list items', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, CodeBlock, List, Indent]);
		editor.setData('<p>Indented</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('indent');
		editor.execute('indent');
		expect(paragraph.getAttribute('indent')).toBe(2);

		editor.execute('numberedList');
		const list = root.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;

		expect(item.hasAttribute('indent')).toBe(false);
		expect(editor.getData()).toBe('<ol><li>Indented</li></ol>');
		await editor.destroy();
	});

	it('row 6657 / reference-editor#2348: indenting a selected table does not indent the table cell content too', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, CodeBlock, Table, Indent]);
		editor.setData(
			'<table><tr><td><p>aa</p></td><td><p>bb</p></td></tr><tr><td><p>cc</p></td><td><p>dd</p></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));

		editor.execute('indent');

		expect(table.name).toBe(TABLE);
		expect(editor.getData()).not.toContain('margin-left:40px');
		await editor.destroy();
	});

	it('upcasts margin-left into a normalized indent level', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="color:red;margin-left: 80px;">A</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(paragraph.getAttribute('indent')).toBe(2);
		expect(editor.getData()).toBe('<p style="margin-left:80px">A</p>');
		await editor.destroy();
	});

	it('row 14681 / reference-editor#16742: Indent loaded does not drop margin-left from an imported ordered list', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, CodeBlock, List, Indent]);

		editor.setData('<ol style="margin-left:80px;"><li>test</li></ol>');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		expect(item.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(editor.getData()).toBe('<ol style="margin-left:80px"><li>test</li></ol>');
		await editor.destroy();
	});

	it('honors configured offset and max indent', async () => {
		const editor = await TestEditor.create({ indent: { offset: 24, max: 2 } });
		editor.setData('<p>A</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('indent');
		editor.execute('indent');
		editor.execute('indent');

		expect(paragraph.getAttribute('indent')).toBe(2);
		expect(editor.getData()).toBe('<p style="margin-left:48px">A</p>');
		await editor.destroy();
	});

	it('row 11270 / reference-editor#11499: repeated default indents stop at the configured safety cap', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		for (let i = 0; i < 50; i++) editor.execute('indent');

		expect(paragraph.getAttribute('indent')).toBe(10);
		expect(editor.getData()).toBe('<p style="margin-left:400px">A</p>');
		await editor.destroy();
	});

	it('registers indent and outdent toolbar buttons', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('indent')).toBe(true);
		expect(editor.ui.componentFactory.has('outdent')).toBe(true);
		const indent = editor.ui.componentFactory.create('indent');
		const outdent = editor.ui.componentFactory.create('outdent');
		indent.render();
		outdent.render();
		expect(indent.element?.getAttribute('aria-label')).toBe('Increase indent');
		expect(outdent.element?.getAttribute('aria-label')).toBe('Decrease indent');
		await editor.destroy();
	});
});
