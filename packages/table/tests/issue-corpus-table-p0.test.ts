// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Plugin, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { TestEditor } from './_helpers.js';
import {
	Table,
	TABLE,
	TABLE_BACKGROUND,
	TABLE_CELL_BACKGROUND,
	TABLE_CELL,
	TABLE_CELL_BORDER,
	TABLE_CELL_COLSPAN,
	TABLE_CELL_HEADER,
	TABLE_CELL_SELECTED,
	TABLE_CELL_WIDTH,
	TABLE_HEIGHT,
	TABLE_ROW,
	TABLE_WIDTH,
} from '../src/index.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

class TestHeading extends Plugin {
	static override readonly pluginName = 'TestHeading';

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register('heading1', { inheritAllFrom: '$block' });
		editor.model.schema.register('heading2', { inheritAllFrom: '$block' });
		editor.conversion.upcast.onElement(
			'h1',
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return { name: 'heading1', children: flattenInlineParagraphWrappers(children) };
			},
			priorities.high,
		);
		editor.conversion.upcast.onElement(
			'h2',
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return { name: 'heading2', children: flattenInlineParagraphWrappers(children) };
			},
			priorities.high,
		);
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading1', view: 'h1' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading1', view: 'h1' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading2', view: 'h2' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading2', view: 'h2' });
	}
}

class TestMediaObject extends Plugin {
	static override readonly pluginName = 'TestMediaObject';

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register('testMediaObject', { inheritAllFrom: '$blockObject' });
		editor.conversion.for('upcast').elementToElement({ view: 'figure', model: 'testMediaObject' });
		editor.conversion.for('dataDowncast').elementToElement({
			model: 'testMediaObject',
			view: (_element, { writer }) => writer.createContainerElement('figure', { 'data-media': 'true' }),
		});
		editor.conversion.for('editingDowncast').elementToElement({
			model: 'testMediaObject',
			view: (_element, { writer }) => writer.createContainerElement('figure', { 'data-media': 'true' }),
		});
	}
}

async function loadUndoPlugin(): Promise<PluginConstructor> {
	const undoModule = (await import(
		pathToFileURL(path.join(import.meta.dirname, '../../undo/dist/index.js')).href
	)) as {
		Undo: PluginConstructor;
	};
	return undoModule.Undo;
}

async function loadAlignmentPlugin(): Promise<PluginConstructor> {
	const alignmentModule = (await import(
		pathToFileURL(path.join(import.meta.dirname, '../../alignment/dist/index.js')).href
	)) as {
		Alignment: PluginConstructor;
	};
	return alignmentModule.Alignment;
}

async function loadImageEditingPlugin(): Promise<PluginConstructor> {
	const imageModule = (await import(
		pathToFileURL(path.join(import.meta.dirname, '../../image/dist/index.js')).href
	)) as {
		ImageEditing: PluginConstructor;
	};
	return imageModule.ImageEditing;
}

async function loadListPlugin(): Promise<PluginConstructor> {
	const listModule = (await import(
		pathToFileURL(path.join(import.meta.dirname, '../../list/dist/index.js')).href
	)) as {
		List: PluginConstructor;
	};
	return listModule.List;
}

describe('C0002 table/table_structure issue-corpus probes', () => {
	it('row 10073 / reference-editor#9795 preserves Reference Editor 4-style table inline width, border, background, and cell styles', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<table style="width:320px;border:2px solid #111;background-color:#eee">' +
				'<tr><td style="width:120px;background-color:#fafafa;border:1px solid #222;text-align:right"><p>Cell</p></td></tr>' +
				'</table>',
		);

		const data = editor.getData();
		expect(data).toContain('width:320px');
		expect(data).toContain('border:2px solid #111');
		expect(data).toContain('background-color:#eee');
		expect(data).toContain('width:120px');
		expect(data).toContain('background-color:#fafafa');
		expect(data).toContain('border:1px solid #222');
		expect(data).toContain('text-align:right');

		await editor.destroy();
	});

	it('row 9857 / reference-editor#9479: merge toolbar button disables when the merge command is disabled', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><th><p>H</p></th></tr><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 0 });
		const command = editor.commands.get('mergeTableCells')!;
		command.refresh();
		expect(command.isEnabled).toBe(false);

		const button = editor.ui.componentFactory.create('mergeTableCells');
		button.render();
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.element?.getAttribute('aria-disabled')).toBe('true');

		button.fire('execute');
		expect(editor.getData()).toBe(
			'<table><tr><th scope="col"><p>H</p></th></tr><tr><td><p>A</p></td></tr></table>',
		);

		button.destroy();
		await editor.destroy();
	});

	it('row 8324 / reference-editor#7353: table editing styles reset cell paragraph margins except between paragraphs', async () => {
		document.getElementById('editor-clone-table-content-styles')?.remove();

		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles');

		expect(style?.textContent).toContain('.editor-table-cell > p');
		expect(style?.textContent).toContain('margin: 0');
		expect(style?.textContent).toContain('.editor-table-cell > p + p');
		expect(style?.textContent).toContain('overflow-wrap: anywhere');
		expect(style?.textContent).toContain('word-break: break-word');
		await editor.destroy();
	});

	it('row 13198 / reference-editor#14386: table cell content wraps long unbroken text across engines', async () => {
		document.getElementById('editor-clone-table-content-styles')?.remove();

		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles');

		expect(style?.textContent).toContain('.editor-table-cell');
		expect(style?.textContent).toContain('overflow-wrap: anywhere');
		expect(style?.textContent).toContain('word-break: break-word');
		editor.setData(
			'<table><colgroup><col style="width:400px"></colgroup><tr><td style="width:400px"><p>999999999999999999999999999999999999</p></td></tr></table>',
		);
		expect(editor.getData()).toContain('<col style="width:400px">');
		expect(editor.getData()).toContain('width:400px');
		await editor.destroy();
	});

	it('row 13210 / reference-editor#14404: imported figure table width remains editable after reload', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<figure class="table" style="width:500px"><table class="ck-table-resized"><tr><td><p>A</p></td></tr></table></figure>',
		);

		const table = firstTable(editor)!;
		expect(table.getAttribute(TABLE_WIDTH)).toBe('500px');
		expect(editor.getData()).toContain('<table class="ck-table-resized" style="width:500px">');
		expect(editor.getData()).not.toContain('<figure');

		selectCell(editor, 0, 0);
		editor.execute('tableProperties', { width: '700px' });

		expect(table.getAttribute(TABLE_WIDTH)).toBe('700px');
		expect(editor.getData()).toContain('<table class="ck-table-resized" style="width:700px">');
		expect(editor.getData()).not.toContain('<figure');
		await editor.destroy();
	});

	it('row 6135 / reference-editor#1620: table-cell text-align survives setData(getData())', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td style="text-align:center"><p>Centered</p></td></tr></table>');

		const first = editor.getData();
		editor.setData(first);

		expect(editor.getData()).toBe('<table><tr><td style="text-align:center"><p>Centered</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 13137 / reference-editor#14309: hsl border colors with internal spaces survive table normalization', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="border-width:5px;border-style:solid;border-color:hsl( 0, 100%, 50% )"><p>Color</p></td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tr><td style="border:5px solid hsl( 0, 100%, 50% )"><p>Color</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 6564 / reference-editor#3274: empty tr input is normalized to a valid cell without crashing', async () => {
		const editor = await TestEditor.create();

		expect(() => editor.setData('<table><tr></tr><tr><td><p>ok</p></td></tr></table>')).not.toThrow();
		expect(editor.getData()).toBe('<table><tr><td><p></p></td></tr><tr><td><p>ok</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 6643 / reference-editor#3275: table operations ignore caption children when walking rows', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><caption>Caption</caption><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');

		selectCell(editor, 0, 0);
		expect(() =>
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 }),
		).not.toThrow();
		expect(() => editor.execute('mergeTableCells')).not.toThrow();
		expect(editor.getData()).toContain('<caption>Caption</caption>');
		expect(editor.getData()).toContain('<td><p>A</p><p>B</p></td>');
		expect(editor.getData()).not.toContain('colspan="2"');
		await editor.destroy();
	});

	it('row 6668 / reference-editor#3276: inserting a table into a mixed heading/table range does not throw', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeading, Table]);
		editor.setData('<h1>Heading</h1><table><tr><td><p>A</p></td></tr></table><h2>Tail</h2>');

		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			const start = writer.createPositionAt(root.getChild(0) as model.Element, 0);
			const end = writer.createPositionAt(root.getChild(2) as model.Element, 'end');
			writer.setSelection(writer.createRange(start, end));
		});

		expect(() => editor.execute('insertTable', { rows: 1, columns: 1 })).not.toThrow();
		expect(tableCount(editor)).toBeGreaterThanOrEqual(2);
		await editor.destroy();
	});

	it('row 11107 / reference-editor#11281: inserting a table inside a numbered list keeps the list item instead of restarting the list', async () => {
		const List = await loadListPlugin();
		const editor = await TestEditor.create({}, [Paragraph, List, Table]);
		editor.setData('<ol><li>One</li><li>Two</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		editor.execute('insertTable', { rows: 1, columns: 1 });

		expect(editor.model.getRoot('main')!.getChild(0)).toBe(list);
		expect(first.getChild(1)).toBeInstanceOf(model.Element);
		expect((first.getChild(1) as model.Element).name).toBe(TABLE);
		expect(editor.getData()).toBe(
			'<ol><li>One<table><tr><td><p></p></td></tr></table><p></p></li><li>Two</li></ol>',
		);
		await editor.destroy();
	});

	it('row 5720 / reference-editor#3250: insertTable is disabled while a media object is selected', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestMediaObject, Table]);
		editor.setData('<figure></figure><p>After</p>');
		const media = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(media)));
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const command = editor.commands.get('insertTable')!;
		command.refresh();

		expect(command.isEnabled).toBe(false);
		editor.execute('insertTable', { rows: 1, columns: 1 });
		expect(tableCount(editor)).toBe(0);
		await editor.destroy();
	});

	it('rows 6136/6138 / reference-editor#1621/#3264: arrowing down from the last cell exits a single table', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const root = editor.model.getRoot('main')!;
		const table = root.getChild(0) as model.Element;
		const paragraph = cellAt(table, 0, 0)!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(root.childCount).toBe(2);
		expect((root.getChild(0) as model.Element).name).toBe(TABLE);
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(1));
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('row 19519 / slate#6034: typing after exiting the last table cell does not duplicate into the table', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const root = editor.model.getRoot('main')!;
		const table = root.getChild(0) as model.Element;
		const paragraph = cellAt(table, 0, 0)!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
		const outside = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.insertText('x', {}, outside, 'end'));

		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table><p>x</p>');
		expect((paragraph.getChild(0) as model.Text).data).toBe('A');
		await editor.destroy();
	});

	it('row 8461 / reference-editor#7535: Shift+Tab from the first table cell moves before the table', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const root = editor.model.getRoot('main')!;
		const table = root.getChild(0) as model.Element;
		const paragraph = cellAt(table, 0, 0)!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(root.childCount).toBe(2);
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect((root.getChild(1) as model.Element).name).toBe(TABLE);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(0));
		expect(editor.getData()).toBe('<p></p><table><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 6801 / reference-editor#3281: removing a row and changing header-cell attributes in one batch does not crash downcast', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><th><p>H</p></th><th><p>H2</p></th></tr><tr><td><p>A</p></td><td><p>B</p></td></tr></table>',
		);

		const table = firstTable(editor)!;
		expect(() => {
			editor.model.change(writer => {
				const first = rowAt(table, 0)!;
				const second = rowAt(table, 1)!;
				writer.remove(first);
				for (const cell of cellsIn(second)) writer.setAttribute(TABLE_CELL_HEADER, true, cell);
			});
			editor.editing.forceRender();
		}).not.toThrow();
		expect(editor.getData()).toBe(
			'<table><tr><th scope="col"><p>A</p></th><th scope="col"><p>B</p></th></tr></table>',
		);
		await editor.destroy();
	});

	it('row 9091 / reference-editor#8393: nested table with border-bottom cell style loads without throwing', async () => {
		const editor = await TestEditor.create();

		expect(() =>
			editor.setData(
				'<table><tbody><tr><td><table><tbody><tr><td style="border-bottom: 0 solid #fff;"> </td></tr></tbody></table></td></tr></tbody></table>',
			),
		).not.toThrow();
		const data = editor.getData();
		expect(data.match(/<table/g)).toHaveLength(2);
		expect(data).toContain('<p></p>');
		await editor.destroy();
	});

	it('row 9866 / reference-editor#9490: identical side border styles upcast to one table and cell border shorthand', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table style="border-top:solid;border-right:solid;border-bottom:solid;border-left:solid">' +
				'<tr><td style="border-top:2px solid red;border-right:2px solid red;border-bottom:2px solid red;border-left:2px solid red">' +
				'<p>A</p></td></tr></table>',
		);

		const data = editor.getData();
		expect(data).toBe(
			'<table style="border:solid"><tr><td style="border:2px solid red"><p>A</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 9859 / reference-editor#9481: cell properties can override cell text alignment after toolbar alignment', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td style="text-align:center"><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);

		editor.execute('cellProperties', { alignment: 'right' } as { alignment: string });

		expect(editor.getData()).toBe('<table><tr><td style="text-align:right"><p>A</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('row 9890 / reference-editor#9536: table and cell width styles upcast in their own contexts', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="width:80%"><tr><td style="width:120px"><p>A</p></td></tr></table>');

		const table = firstTable(editor)!;
		const cell = cellAt(table, 0, 0)!;
		expect(table.getAttribute(TABLE_WIDTH)).toBe('80%');
		expect(cell.getAttribute(TABLE_CELL_WIDTH)).toBe('120px');
		expect(editor.getData()).toBe(
			'<table style="width:80%"><tr><td style="width:120px"><p>A</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11104 / reference-editor#11277: table default properties are applied while upcasting a plain table', async () => {
		const editor = await TestEditor.create({
			table: {
				tableProperties: {
					defaultProperties: {
						borderStyle: 'dashed',
						borderColor: 'red',
						borderWidth: '3px',
						alignment: 'left',
						width: '550px',
						height: '450px',
						backgroundColor: 'green',
					},
				},
			},
		});

		editor.setData('<table><tr><td><p>Month</p></td><td><p>Savings</p></td></tr></table>');

		const table = firstTable(editor)!;
		expect(table.getAttribute(TABLE_WIDTH)).toBe('550px');
		expect(table.getAttribute(TABLE_HEIGHT)).toBe('450px');
		expect(table.getAttribute('tableBorder')).toBe('3px dashed red');
		expect(table.getAttribute('tableBackground')).toBe('green');
		expect(table.getAttribute('tableAlignment')).toBe('left');
		expect(editor.getData()).toContain(
			'<table style="width:550px;height:450px;border:3px dashed red;background-color:green;margin-left:0;margin-right:auto">',
		);
		await editor.destroy();
	});

	it('row 9025 / reference-editor#8299: deeply nested table cell with inline font-weight loads without internal errors', async () => {
		const editor = await TestEditor.create();
		const html =
			'<table><tbody><tr><td><table><tbody><tr><td><table><tbody><tr><td style="font-weight: bold;">foo</td></tr></tbody></table></td></tr></tbody></table></td></tr></tbody></table>';

		expect(() => editor.setData(html)).not.toThrow();
		const data = editor.getData();
		expect(data.match(/<table/g)).toHaveLength(3);
		expect(data).toContain('foo');
		await editor.destroy();
	});

	it('row 9131 / reference-editor#8456: text alignment command is disabled for a selected table', async () => {
		const editor = await TestEditor.create({}, [Paragraph, await loadAlignmentPlugin(), Table]);
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));
		editor.commands.get('alignment')?.refresh();

		expect(editor.commands.get('alignment')?.isEnabled).toBe(false);
		editor.execute('alignment', { value: 'left' });
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('rows 9168/9414 / reference-editor#8511/#8857: cell properties work when the cell contains only a selected image', async () => {
		const editor = await TestEditor.create({}, [Paragraph, await loadImageEditingPlugin(), Table]);
		editor.setData(
			`<table><tr><td><figure class="image"><img src="${PNG}" alt="only image"></figure></td><td><p>B</p></td></tr></table>`,
		);
		const table = firstTable(editor)!;
		const image = cellAt(table, 0, 0)!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		editor.commands.get('cellProperties')?.refresh();

		expect(editor.commands.get('cellProperties')?.isEnabled).toBe(true);
		editor.execute('cellProperties', { background: '#ffeeaa' });
		expect(cellAt(table, 0, 0)?.getAttribute(TABLE_CELL_BACKGROUND)).toBe('#ffeeaa');
		expect(editor.getData()).toContain('background-color:#ffeeaa');
		await editor.destroy();
	});

	it('row 13267 / reference-editor#14495: table and cell color properties accept uppercase RGB/HSL function names', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');

		editor.execute('tableProperties', { background: 'RGB(255,20,30)' });
		selectCell(editor, 0, 0);
		editor.execute('cellProperties', { background: 'HSL(339,55%,40%)' });

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = cellAt(table, 0, 0)!;
		expect(table.getAttribute('tableBackground')).toBe('rgb(255,20,30)');
		expect(cell.getAttribute(TABLE_CELL_BACKGROUND)).toBe('hsl(339,55%,40%)');
		expect(editor.getData()).toContain('background-color:rgb(255,20,30)');
		expect(editor.getData()).toContain('background-color:hsl(339,55%,40%)');
		await editor.destroy();
	});

	it('row 15023 / reference-editor#17386: table color commands normalize color-picker HSL whitespace', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');

		editor.execute('tableProperties', { background: 'hsl( 0, 75%, 60% )' });
		selectCell(editor, 0, 0);
		editor.execute('cellProperties', { background: 'hsl(0, 75%, 60%)' });

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = cellAt(table, 0, 0)!;
		expect(table.getAttribute(TABLE_BACKGROUND)).toBe('hsl(0,75%,60%)');
		expect(cell.getAttribute(TABLE_CELL_BACKGROUND)).toBe('hsl(0,75%,60%)');
		expect(editor.getData()).toContain('background-color:hsl(0,75%,60%)');
		expect(editor.getData()).not.toContain('hsl(0, 75%, 60%)');
		await editor.destroy();
	});

	it('row 7684 / reference-editor#6265: undoing table and cell background style changes stays on flat table/cell ranges', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, await loadUndoPlugin()]);
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);

		expect(() => editor.execute('tableProperties', { background: '#ffeeaa' })).not.toThrow();
		expect(() => editor.execute('cellProperties', { background: '#ccddff' })).not.toThrow();
		expect(editor.getData()).toContain('background-color:#ffeeaa');
		expect(editor.getData()).toContain('background-color:#ccddff');
		expect(() => editor.execute('undo')).not.toThrow();
		expect(() => editor.execute('undo')).not.toThrow();
		expect(editor.getData()).not.toContain('background-color:#ffeeaa');
		expect(editor.getData()).not.toContain('background-color:#ccddff');
		await editor.destroy();
	});

	it('row 7716 / reference-editor#6299: out-of-bounds cell selection clamps to the table instead of collapsing', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);

		selectCell(editor, 0, 0);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 100, toColumn: 100 });

		expect(selectedCellCount(editor)).toBe(4);
		await editor.destroy();
	});

	it('row 7678 / reference-editor#6260: repeated horizontal cell merges keep paragraph blocks, not inline wrappers', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td><td><p>C</p></td></tr></table>');

		selectCell(editor, 0, 0);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		editor.execute('mergeTableCells');
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 2 });
		editor.execute('mergeTableCells');

		expect(editor.getData()).toBe('<table><tr><td><p>A</p><p>B</p><p>C</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('row 7794 / reference-editor#6378: merging up or left preserves the active colored cell background', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);

		selectCell(editor, 1, 1);
		editor.execute('cellProperties', { background: '#ffeeaa' });
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 1, toRow: 1, toColumn: 1 });
		selectCell(editor, 1, 1);
		editor.execute('mergeTableCells');

		expect(cellAt(firstTable(editor)!, 0, 1)?.getAttribute(TABLE_CELL_BACKGROUND)).toBe('#ffeeaa');
		expect(editor.getData()).toContain('rowspan="2"');
		expect(editor.getData()).toContain('background-color:#ffeeaa');
		await editor.destroy();
	});

	it('row 7938 / reference-editor#6521: merge is disabled for mixed header and data cells', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>H</p></td><td><p>A</p></td></tr></table>');

		selectCell(editor, 0, 0);
		editor.execute('cellProperties', { header: true });
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		const command = editor.commands.get('mergeTableCells')!;
		command.refresh();

		expect(command.isEnabled).toBe(false);
		editor.execute('mergeTableCells');
		expect(editor.getData()).toBe('<table><tr><th scope="col"><p>H</p></th><td><p>A</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('row 7966 / reference-editor#6549: inserting a row below a colspan row repeats that row geometry', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td colspan="2"><p>A</p></td><td><p>B</p></td></tr></table>');

		selectCell(editor, 0, 0);
		editor.execute('insertTableRowBelow');
		const table = firstTable(editor)!;
		const insertedRow = rowAt(table, 1)!;
		const insertedCells = cellsIn(insertedRow);

		expect(insertedCells).toHaveLength(2);
		expect(insertedCells[0]?.getAttribute(TABLE_CELL_COLSPAN)).toBe(2);
		expect(editor.getData()).toBe(
			'<table><tr><td colspan="2"><p>A</p></td><td><p>B</p></td></tr><tr><td colspan="2"><p></p></td><td><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 7983 / reference-editor#6568: selecting hundreds of cells uses cell markers without exploding ranges', async () => {
		const editor = await TestEditor.create();
		editor.setData(largeTableHtml(220, 4));

		selectCell(editor, 0, 0);
		const started = performance.now();
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 199, toColumn: 3 });
		const elapsed = performance.now() - started;

		expect(selectedCellCount(editor)).toBe(800);
		expect([...editor.model.selection.getRanges()]).toHaveLength(1);
		expect(elapsed).toBeLessThan(1000);
		await editor.destroy();
	});

	it('row 7984 / reference-editor#6569: deleting more than 100 rows keeps numeric row order sane', async () => {
		const editor = await TestEditor.create();
		editor.setData(largeTableHtml(125, 1));

		for (let row = 124; row >= 25; row--) {
			selectCell(editor, row, 0);
			editor.execute('deleteTableRow');
		}

		const table = firstTable(editor)!;
		expect(rowsIn(table)).toHaveLength(25);
		expect(cellAt(table, 0, 0)?.getChild(0)).toBeInstanceOf(model.Element);
		expect(editor.getData()).toContain('<p>0-0</p>');
		expect(editor.getData()).toContain('<p>24-0</p>');
		expect(editor.getData()).not.toContain('<p>25-0</p>');
		expect(editor.getData()).not.toContain('<p>124-0</p>');
		await editor.destroy();
	});

	it('row 8081 / reference-editor#6667: merging across header/data cells keeps header state unchanged', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><th><p>Milk</p></th></tr><tr><td><p>Below 1</p></td></tr><tr><td><p>Below 2</p></td></tr></table>',
		);

		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 2, toColumn: 0 });
		const command = editor.commands.get('mergeTableCells')!;
		command.refresh();

		expect(command.isEnabled).toBe(false);
		editor.execute('mergeTableCells');
		expect(editor.getData()).toBe(
			'<table><tr><th scope="col"><p>Milk</p></th></tr><tr><td><p>Below 1</p></td></tr><tr><td><p>Below 2</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 7839 / reference-editor#6422: split row-spanned cell then delete column without empty rows or null rows', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td rowspan="2"><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td></tr></table>',
		);

		selectCell(editor, 0, 0);
		expect(() => editor.execute('splitTableCell')).not.toThrow();
		expect(() => editor.execute('deleteTableColumn')).not.toThrow();
		expect(editor.getData()).not.toMatch(/<tr>\s*<\/tr>/);
		await editor.destroy();
	});

	it('row 7846 / reference-editor#6429: deleting a column removes rows made empty by rowspans', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td rowspan="2"><p>1</p></td><td><p>2</p></td></tr><tr><td><p>3</p></td></tr></table>',
		);

		selectCell(editor, 1, 0);
		expect(() => editor.execute('deleteTableColumn')).not.toThrow();
		expect(editor.getData()).toBe('<table><tr><td><p>1</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('row 9091 / reference-editor#8393: nested table cells with border-bottom style load without undefined-cell errors', async () => {
		const editor = await TestEditor.create();

		expect(() =>
			editor.setData(
				'<table><tr><td><table><tr><td style="border-bottom:1px solid #000"><p>nested</p></td></tr></table></td></tr></table>',
			),
		).not.toThrow();
		expect(editor.getData()).toContain('<table><tr><td><p>nested</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 9778 / reference-editor#9360: th cells without thead do not turn later td cells into th', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><th>Persuasive Genres</th><th>Mode</th><th>Medium</th></tr><tr><td>AD</td><td>Visual and Written</td><td>Digital</td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tr><th scope="col"><p>Persuasive Genres</p></th><th scope="col"><p>Mode</p></th><th scope="col"><p>Medium</p></th></tr><tr><td><p>AD</p></td><td><p>Visual and Written</p></td><td><p>Digital</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11408 / reference-editor#11696: split cells inherit the merged cell style instead of losing it', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="border:2px solid red"><p>A</p></td><td style="border:2px solid red"><p>B</p></td></tr></table>',
		);

		selectCell(editor, 0, 0);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		editor.execute('mergeTableCells');
		expect(cellAt(firstTable(editor)!, 0, 0)?.getAttribute(TABLE_CELL_BORDER)).toBe('2px solid red');
		editor.execute('splitTableCell');

		expect(cellsIn(rowAt(firstTable(editor)!, 0)!).map(cell => cell.getAttribute(TABLE_CELL_BORDER))).toEqual([
			'2px solid red',
			'2px solid red',
		]);
		expect(editor.getData()).toBe(
			'<table><tr><td style="border:2px solid red"><p>A</p><p>B</p></td><td style="border:2px solid red"><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 11842 / reference-editor#12300 and row 13684 / reference-editor#15120: large tables round-trip without stack overflow', async () => {
		const editor = await TestEditor.create();
		const html = largeTableHtml(120, 40);

		expect(() => editor.setData(html)).not.toThrow();
		expect(() => editor.getData()).not.toThrow();
		expect(tableCount(editor)).toBe(1);
		await editor.destroy();
	});

	it('row 12433 / reference-editor#13126: opening/applying empty cell properties does not erase table styles', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table style="width:75%;border:1px solid #999"><tr><td><p>A</p></td><td><p>B</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });

		expect(() => editor.execute('cellProperties', {})).not.toThrow();
		expect(editor.getData()).toContain('style="width:75%;border:1px solid #999"');
		await editor.destroy();
	});

	it('row 15095 / reference-editor#17556: merged table data with header cells remains valid after getData/setData', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A1</p></td><td><p>A2</p></td><td><p>A3</p></td></tr><tr><td><p>B1</p></td><td><p>B2</p></td><td><p>B3</p></td></tr><tr><td><p>C1</p></td><td><p>C2</p></td><td><p>C3</p></td></tr></table>',
		);
		selectCell(editor, 1, 1);
		editor.execute('selectTableCells', { fromRow: 1, fromColumn: 1, toRow: 2, toColumn: 2 });
		editor.execute('mergeTableCells');
		for (let row = 0; row < 3; row++) {
			selectCell(editor, row, 0);
			editor.execute('cellProperties', { header: true });
		}
		const first = editor.getData();

		expect(first).not.toMatch(/<tr>\s*<\/tr>/);
		expect(() => editor.setData(first)).not.toThrow();
		expect(editor.getData()).toBe(first);
		await editor.destroy();
	});

	it('row 15899 / reference-editor#19204: upper-left empty corner stays td when first row and first column are headers', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p></p></td><td><p>Column A</p></td></tr><tr><td><p>Row 1</p></td><td><p>A1</p></td></tr></table>',
		);

		editor.execute('toggleTableHeaderRow', { header: true });
		for (let row = 0; row < 2; row++) {
			selectCell(editor, row, 0);
			editor.execute('cellProperties', { header: true });
		}

		expect(editor.getData()).toBe(
			'<table><tr><td><p></p></td><th scope="col"><p>Column A</p></th></tr><tr><th scope="row"><p>Row 1</p></th><td><p>A1</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});
});

function firstTable(editor: TestEditor): model.Element | null {
	const root = editor.model.getRoot('main');
	if (!root) return null;
	for (const child of root.getChildren()) {
		if (child instanceof model.Element && child.name === TABLE) return child;
	}
	return null;
}

function tableCount(editor: TestEditor): number {
	const root = editor.model.getRoot('main');
	if (!root) return 0;
	return [...root.getChildren()].filter(child => child instanceof model.Element && child.name === TABLE).length;
}

function rowAt(table: model.Element, index: number): model.Element | null {
	return rowsIn(table)[index] ?? null;
}

function rowsIn(table: model.Element): model.Element[] {
	return [...table.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_ROW,
	);
}

function cellAt(table: model.Element, rowIndex: number, cellIndex: number): model.Element | null {
	const row = rowAt(table, rowIndex);
	return row ? (cellsIn(row)[cellIndex] ?? null) : null;
}

function cellsIn(row: model.Element): model.Element[] {
	return [...row.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_CELL,
	);
}

function selectCell(editor: TestEditor, rowIndex: number, cellIndex: number): void {
	editor.model.change(writer => {
		const table = firstTable(editor);
		const cell = table ? cellAt(table, rowIndex, cellIndex) : null;
		const firstChild = cell?.getChild(0);
		if (firstChild instanceof model.Element) writer.setSelection(writer.createPositionAt(firstChild, 0));
	});
}

function selectedCellCount(editor: TestEditor): number {
	const table = firstTable(editor);
	if (!table) return 0;
	return rowsIn(table).reduce(
		(count, row) => count + cellsIn(row).filter(cell => cell.getAttribute(TABLE_CELL_SELECTED) === true).length,
		0,
	);
}

function largeTableHtml(rows: number, columns: number): string {
	let out = '<table>';
	for (let row = 0; row < rows; row++) {
		out += '<tr>';
		for (let column = 0; column < columns; column++) {
			out += `<td><p>${row}-${column}</p></td>`;
		}
		out += '</tr>';
	}
	out += '</table>';
	return out;
}
