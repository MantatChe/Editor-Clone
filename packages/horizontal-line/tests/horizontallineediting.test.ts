// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { SelectAll } from '../../select-all/src/index.js';
import { HorizontalLine, TestEditor } from './_helpers.js';

describe('HorizontalLineEditing', () => {
	it('registers a block object schema element', async () => {
		const editor = await TestEditor.create();
		const schema = editor.model.schema;
		expect(schema.isRegistered('horizontalLine')).toBe(true);
		expect(schema.isBlock('horizontalLine')).toBe(true);
		expect(schema.isObject('horizontalLine')).toBe(true);
		expect(schema.checkChild(editor.model.getRoot('main')!, 'horizontalLine')).toBe(true);
		await editor.destroy();
	});

	it('round-trips <hr> as a horizontalLine model element', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p><hr><p>B</p>');
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(1) as model.Element).name).toBe('horizontalLine');
		expect(editor.getData()).toBe('<p>A</p><hr><p>B</p>');
		await editor.destroy();
	});

	it('row 11490 / reference-editor#11795: select-all selects a document containing only a horizontal line', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HorizontalLine, SelectAll]);
		editor.setData('<hr>');

		expect(() => editor.execute('selectAll')).not.toThrow();
		const root = editor.model.getRoot('main')!;
		expect(editor.model.selection.containsEntireContent(root)).toBe(true);
		expect(editor.model.selection.getFirstRange()?.start.parent).toBe(root);
		expect(editor.model.selection.getFirstRange()?.end.parent).toBe(root);
		await editor.destroy();
	});

	it('inserts an <hr> after the current text block and moves caret to a following paragraph', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute('horizontalLine');

		expect(editor.getData()).toBe('<p>A</p><hr><p></p>');
		expect((root.getChild(1) as model.Element).name).toBe('horizontalLine');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(2));
		await editor.destroy();
	});

	it('row 9486 / reference-editor#8947: inserting before a heading leaves the caret in a paragraph after the line', async () => {
		const { Heading } = await import('../../heading/dist/index.js');
		const editor = await TestEditor.create({}, [Paragraph, Heading, HorizontalLine]);
		editor.setData('<p></p><h2>Heading</h2>');
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 0)));

		editor.execute('horizontalLine');

		const position = editor.model.selection.getFirstPosition();
		expect(position?.parent).toBe(root.getChild(2));
		expect((position?.parent as model.Element).name).toBe('paragraph');
		expect((root.getChild(3) as model.Element).name).toBe('heading2');
		await editor.destroy();
	});

	it('registers a toolbar button bound to the command', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('horizontalLine')).toBe(true);
		const button = editor.ui.componentFactory.create('horizontalLine');
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Horizontal line');
		await editor.destroy();
	});
});
