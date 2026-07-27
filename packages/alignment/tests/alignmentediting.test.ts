// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Alignment } from '../src/index.js';
import { TestEditor } from './_helpers.js';
import { Table } from '../../table/src/index.js';
import { List, LIST_ITEM_MODEL } from '../../list/src/index.js';

function keyEvent(key: string, ctrlKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true });
}

describe('AlignmentEditing', () => {
	it('allows an alignment attribute on text block elements', async () => {
		const editor = await TestEditor.create();
		const paragraph = new model.Element('paragraph');
		const heading = new model.Element('heading2');
		const codeBlock = new model.Element('codeBlock');
		expect(editor.model.schema.checkAttribute(paragraph, 'alignment')).toBe(true);
		expect(editor.model.schema.checkAttribute(heading, 'alignment')).toBe(true);
		expect(editor.model.schema.checkAttribute(codeBlock, 'alignment')).toBe(true);
		await editor.destroy();
	});

	it('applies center alignment to the current paragraph and downcasts style', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		editor.editing.forceRender();
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('alignment', { value: 'center' });

		expect(paragraph.getAttribute('alignment')).toBe('center');
		expect(editor.commands.get('alignment')?.value).toBe('center');
		expect(editor.getData()).toBe('<p style="text-align:center">Hello</p>');
		await editor.destroy();
	});

	it('updates the editing view when alignment changes incrementally', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		editor.editing.forceRender();
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('alignment', { value: 'center' });

		const viewParagraph = editor.editing.conversion.mapper.toViewElement(paragraph);
		expect(viewParagraph?.getAttribute('style')).toBe('text-align:center');
		await editor.destroy();
	});

	it('applies right alignment to all selected sibling text blocks', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p><h2>B</h2><p>C</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(1) as model.Element, 'end'),
				),
			);
		});

		editor.execute('alignment', { value: 'right' });

		expect(editor.getData()).toBe('<p style="text-align:right">A</p><h2 style="text-align:right">B</h2><p>C</p>');
		await editor.destroy();
	});

	it('row 29772 / tinymce#9778: select-all alignment descends into table cell blocks', async () => {
		const editor = await TestEditor.create({}, [Table, Alignment]);
		editor.setData(
			'<p>Intro</p><table><tr><td><p>A1</p></td><td><p>B1</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table><p>Outro</p>',
		);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

		editor.execute('alignment', { value: 'right' });

		expect(editor.getData()).toBe(
			'<p style="text-align:right">Intro</p><table><tr><td><p style="text-align:right">A1</p></td><td><p style="text-align:right">B1</p></td></tr><tr><td><p style="text-align:right">A2</p></td><td><p style="text-align:right">B2</p></td></tr></table><p style="text-align:right">Outro</p>',
		);
		await editor.destroy();
	});

	it('row 14344 / reference-editor#16186 and reverse row 29248 / tinymce#8441: center alignment keeps list markers with centered text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Alignment]);
		editor.setData('<ul><li>One</li><li>Two</li></ul><ol><li>Three</li></ol>');
		const root = editor.model.getRoot('main')!;
		const unordered = root.getChild(0) as model.Element;
		const ordered = root.getChild(1) as model.Element;
		const first = unordered.getChild(0) as model.Element;
		const last = ordered.getChild(0) as model.Element;

		expect(editor.model.schema.checkAttribute(LIST_ITEM_MODEL, 'alignment')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(last, 'end')),
			);
		});
		editor.execute('alignment', { value: 'center' });

		expect(first.getAttribute('alignment')).toBe('center');
		expect(last.getAttribute('alignment')).toBe('center');
		expect(editor.getData()).toBe(
			'<ul><li style="list-style-position: inside;text-align:center">One</li><li style="list-style-position: inside;text-align:center">Two</li></ul><ol><li style="list-style-position: inside;text-align:center">Three</li></ol>',
		);
		await editor.destroy();
	});

	it('row 14748 / reference-editor#16866: justify alignment on lists does not insert paragraph wrappers into list items', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Alignment]);
		editor.setData('<ul><li><span>First</span></li><li><span>Second</span></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(second, 'end')),
			);
		});
		editor.execute('alignment', { value: 'justify' });

		expect(first.getAttribute('alignment')).toBe('justify');
		expect(second.getAttribute('alignment')).toBe('justify');
		const data = editor.getData();
		expect(data).toBe(
			'<ul><li style="list-style-position: inside;text-align:justify">First</li><li style="list-style-position: inside;text-align:justify">Second</li></ul>',
		);
		expect(data).not.toContain('<li><p');
		expect(data).not.toContain('<li style="list-style-position: inside;text-align:justify"><p');
		await editor.destroy();
	});

	it('upcasts text-align style into the block alignment attribute', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="color:red;text-align: justify;">A</p>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(block.getAttribute('alignment')).toBe('justify');
		expect(editor.getData()).toBe('<p style="text-align:justify">A</p>');
		await editor.destroy();
	});

	it('row 9818 / reference-editor#9425: inner paragraph alignment wins over wrapper div alignment', async () => {
		const editor = await TestEditor.create();
		editor.setData('<div style="text-align: justify;"><p style="text-align: center;">JavaScript</p></div>');

		expect(editor.getData()).toBe('<p style="text-align:center">JavaScript</p>');
		await editor.destroy();
	});

	it('can downcast alignment to classes when configured', async () => {
		const editor = await TestEditor.create({ alignment: { output: 'class' } });
		editor.setData('<p>A</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('alignment', { value: 'justify' });

		expect(editor.getData()).toBe('<p class="ck-align-justify">A</p>');
		await editor.destroy();
	});

	it('row 10671 / reference-editor#10667: keyboard shortcuts apply text alignment', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		expect(editor.keystrokes.press(keyEvent('e'))).toBe(true);
		expect(paragraph.getAttribute('alignment')).toBe('center');
		expect(editor.keystrokes.press(keyEvent('r'))).toBe(true);
		expect(paragraph.getAttribute('alignment')).toBe('right');
		expect(editor.keystrokes.press(keyEvent('j'))).toBe(true);
		expect(paragraph.getAttribute('alignment')).toBe('justify');
		expect(editor.keystrokes.press(keyEvent('l'))).toBe(true);
		expect(paragraph.getAttribute('alignment')).toBe('left');

		await editor.destroy();
	});

	it('row 10903 / reference-editor#10981: Backspace in an empty aligned paragraph clears the alignment style', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="text-align:center"></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });

		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(paragraph.hasAttribute('alignment')).toBe(false);
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 11000 / reference-editor#11131: can restrict alignment to configured block tags', async () => {
		const editor = await TestEditor.create({ alignment: { allowedBlocks: ['p'] } });
		editor.setData('<p>A</p><h2>B</h2>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		const heading = root.getChild(1) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));
		editor.execute('alignment', { value: 'center' });
		expect(heading.hasAttribute('alignment')).toBe(false);
		expect(editor.getData()).toBe('<p>A</p><h2>B</h2>');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute('alignment', { value: 'right' });
		expect(paragraph.getAttribute('alignment')).toBe('right');
		expect(editor.getData()).toBe('<p style="text-align:right">A</p><h2>B</h2>');
		await editor.destroy();
	});

	it('row 11063 / reference-editor#11207: align left writes an explicit style to override inherited page alignment', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('alignment', { value: 'left' });

		expect(paragraph.getAttribute('alignment')).toBe('left');
		expect(editor.getData()).toBe('<p style="text-align:left">Hello</p>');
		await editor.destroy();
	});

	it('class output preserves non-alignment editing styles on code blocks', async () => {
		const editor = await TestEditor.create({ alignment: { output: 'class' } });
		editor.setData('<pre><code class="language-javascript">let x;</code></pre>');
		editor.editing.forceRender();
		const codeBlock = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(codeBlock, 'end')));
		const viewPreBefore = editor.editing.conversion.mapper.toViewElement(codeBlock);
		const styleBefore = viewPreBefore?.getAttribute('style');

		editor.execute('alignment', { value: 'center' });

		const viewPre = editor.editing.conversion.mapper.toViewElement(codeBlock);
		expect(viewPre?.getAttribute('class')).toContain('ck-align-center');
		expect(styleBefore).toBeTruthy();
		expect(viewPre?.getAttribute('style')).toBe(styleBefore);
		expect(viewPre?.getAttribute('style')).not.toContain('text-align');
		await editor.destroy();
	});

	it('registers an alignment dropdown bound to the command', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('alignment')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('alignment');
		dropdown.render();
		expect(dropdown.element?.querySelector('select[aria-label="Alignment"]')).toBeTruthy();
		await editor.destroy();
	});
});
