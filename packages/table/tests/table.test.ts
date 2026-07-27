// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { HardBreak } from '../../hard-break/dist/index.js';
import { HtmlEmbed, wrapHtmlEmbedMarkup } from '../../html-embed/dist/index.js';
import { Undo } from '../../undo/dist/index.js';
import { TestEditor } from './_helpers.js';
import {
	Table,
	TABLE_ALIGNMENT,
	TABLE_ATTRIBUTES_ATTRIBUTE,
	TABLE_BACKGROUND,
	TABLE_BORDER,
	TABLE_CAPTION_ATTRIBUTES,
	TABLE_CELL,
	TABLE_CELL_ALIGNMENT,
	TABLE_CELL_ATTRIBUTES_ATTRIBUTE,
	TABLE_CELL_BACKGROUND,
	TABLE_CELL_BORDER,
	TABLE_CELL_HEADER,
	TABLE_CELL_COLSPAN,
	TABLE_CELL_ROWSPAN,
	TABLE_CELL_SELECTED,
	TABLE_CELL_VERTICAL_ALIGNMENT,
	TABLE_CELL_WIDTH,
	TABLE_COLUMN_WIDTHS,
	TABLE_HEIGHT,
	TABLE_LAYOUT,
	TABLE_TEXT_ALIGN,
	TABLE_WIDTH,
} from '../src/index.js';

class TestBlockWidget extends Plugin {
	static override readonly pluginName = 'TestBlockWidget';

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register('testBlockWidget', { inheritAllFrom: '$blockObject' });
		editor.conversion.for('upcast').elementToElement({ view: 'figure', model: 'testBlockWidget' });
		editor.conversion.for('dataDowncast').elementToElement({
			model: 'testBlockWidget',
			view: (_element, { writer }) => writer.createContainerElement('figure', { 'data-test-block': 'true' }),
		});
		editor.conversion.for('editingDowncast').elementToElement({
			model: 'testBlockWidget',
			view: (_element, { writer }) => writer.createContainerElement('figure', { 'data-test-block': 'true' }),
		});
	}
}

class InlineStyleSchemaPlugin extends Plugin {
	static override readonly pluginName = 'InlineStyleSchemaPlugin';

	override init(): void {
		for (const key of ['fontFamily', 'fontSize', 'fontColor', 'fontBackgroundColor', 'bold', 'italic'] as const) {
			this.editor.model.schema.extend('$text', { allowAttributes: key });
		}
	}
}

describe('Table', () => {
	it('round-trips a rectangular table with paragraph content', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tbody><tr><td><p>A</p></td><th>B</th></tr><tr><td>C</td><td><p>D</p></td></tr></tbody></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p></td><th scope="col"><p>B</p></th></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 14779 / reference-editor#16923: editing table cells expose dimensions without invalid textbox roles', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tbody><tr><td>A</td><td>B</td></tr><tr><td>C</td><th>D</th></tr><tr><td>E</td><td>F</td></tr></tbody></table>',
		);
		const table = firstTable(editor)!;
		const viewTable = editor.editing.mapper.toViewElement(table)!;
		const firstCell = cellAt(table, 0, 0)!;
		const headerCell = cellAt(table, 1, 1)!;
		const viewFirstCell = editor.editing.mapper.toViewElement(firstCell)!;
		const viewHeaderCell = editor.editing.mapper.toViewElement(headerCell)!;

		expect(viewTable.name).toBe('table');
		expect([...table.getChildren()]).toHaveLength(3);
		expect([...((table.getChild(0) as model.Element).getChildren())]).toHaveLength(2);
		expect(viewFirstCell.name).toBe('td');
		expect(viewFirstCell.getAttribute('role')).toBeUndefined();
		expect(viewFirstCell.getAttribute('aria-label')).toBe('Table cell, row 1 column 1');
		expect(viewHeaderCell.name).toBe('th');
		expect(viewHeaderCell.getAttribute('role')).toBeUndefined();
		expect(viewHeaderCell.getAttribute('aria-label')).toBe('Table header cell, row 2 column 2');
		await editor.destroy();
	});

	it('row 13594 / reference-editor#14990: table classes serialize on the table element, not a wrapper', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table class="invoice critical"><tr><td><p>A</p></td></tr></table>');

		expect(editor.getData()).toBe('<table class="invoice critical"><tr><td><p>A</p></td></tr></table>');
		expect(editor.getData()).not.toContain('<figure');
		await editor.destroy();
	});

	it('row 13773 / reference-editor#15269: direct table class and style attributes serialize as attributes', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = firstTable(editor)!;

		editor.model.change(writer => {
			writer.setAttribute('class', 'test', table);
			writer.setAttribute('style', 'background-color:Tomato;', table);
		});

		const data = editor.getData();
		expect(data).toContain('class="test"');
		expect(data).toMatch(/style="[^"]*background-color:\s*Tomato/i);
		expect(data).not.toContain('0:b');
		expect(data).not.toContain('1:a');
		await editor.destroy();
	});

	it('row 14837 / reference-editor#17029: a selected table accepts a class from a custom command', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = firstTable(editor)!;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(table));
			const selected = editor.model.selection.getSelectedElement();
			expect(selected).toBe(table);
			if (selected instanceof model.Element && selected.name === 'table') {
				writer.setAttribute('class', 'borderless-table', selected);
			}
		});

		expect(editor.getData()).toBe('<table class="borderless-table"><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 13910 / reference-editor#15486: table properties height applies to data and editing output', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tbody><tr><td><p>A</p></td></tr></tbody></table>');
		const table = firstTable(editor)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(table, 0)));

		editor.execute('tableProperties', { width: '50%', height: '50%' });
		await Promise.resolve();

		expect(table.getAttribute(TABLE_WIDTH)).toBe('50%');
		expect(table.getAttribute(TABLE_HEIGHT)).toBe('50%');
		expect(editor.editing.mapper.toViewElement(table)?.getAttribute('style')).toContain('height:50%');
		expect(editor.getData()).toContain('style="width:50%;height:50%"');
		await editor.destroy();
	});

	it('row 13913 / reference-editor#15489: table footers round-trip as tfoot sections', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tbody><tr><td><p>Body</p></td></tr></tbody><tfoot><tr><td><p>Foot</p></td></tr></tfoot></table>',
		);
		const table = firstTable(editor)!;
		const rows = [...table.getChildren()].filter(
			(child): child is model.Element => child instanceof model.Element && child.name === 'tableRow',
		);

		expect(rows[1]?.getAttribute('tableSectionName')).toBe('tfoot');
		expect(editor.getData()).toContain('<tfoot><tr><td><p>Foot</p></td></tr></tfoot>');
		await editor.destroy();
	});

	it('row 13616 / reference-editor#15022: multi-level headers can appear in tbody and any column', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tbody><tr><td>Metric</td><th colspan="2">Group</th></tr><tr><td>Revenue</td><th>Q1</th><th>Q2</th></tr></tbody></table>',
		);

		const table = firstTable(editor)!;
		const firstRow = table.getChild(0) as model.Element;
		const secondRow = table.getChild(1) as model.Element;
		const spanningHeader = firstRow.getChild(1) as model.Element;
		const secondColumnHeader = secondRow.getChild(1) as model.Element;

		expect(spanningHeader.getAttribute(TABLE_CELL_HEADER)).toBe(true);
		expect(spanningHeader.getAttribute(TABLE_CELL_COLSPAN)).toBe(2);
		expect(secondColumnHeader.getAttribute(TABLE_CELL_HEADER)).toBe(true);
		expect(editor.getData()).toContain('<th colspan="2" scope="col"><p>Group</p></th>');
		expect(editor.getData()).toContain('<tr><td><p>Revenue</p></td><th scope="col"><p>Q1</p></th><th scope="col"><p>Q2</p></th></tr>');
		await editor.destroy();
	});

	it('row 15555 / reference-editor#18469: table figure width and height override inner table GHS styles', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /^(figure|table|tbody|tr|td)$/i, attributes: true, styles: true, classes: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);
		editor.setData(
			'<figure class="table" style="height:300px;width:200px;">' +
				'<table style="height:100%;width:100%;"><tbody><tr><td>&nbsp;</td></tr></tbody></table>' +
			'</figure>',
		);

		const data = editor.getData();
		expect(data).toContain('style="width:200px;height:300px"');
		expect(data).not.toContain('style="width:100%;height:100%"');
		await editor.destroy();
	});

	it('row 15560 / reference-editor#18482: tbody th cells with colspan or rowspan keep header semantics', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tbody>' +
				'<tr><th colspan="2">Group Header</th><td>Coverage</td></tr>' +
				'<tr><th rowspan="2">AA</th><th>BB</th><td>CC</td></tr>' +
				'<tr><th>DD</th><td>EE</td></tr>' +
				'<tr><th colspan="2">FF</th><td>GG</td></tr>' +
			'</tbody></table>',
		);

		const data = editor.getData();
		expect(data).toContain('<th colspan="2" scope="col"><p>Group Header</p></th>');
		expect(data).toContain('<th rowspan="2" scope="row"><p>AA</p></th>');
		expect(data).toContain('<th colspan="2" scope="row"><p>FF</p></th>');
		expect(data).not.toContain('<td colspan="2"><p>Group Header</p></td>');
		expect(data).not.toContain('<td colspan="2"><p>FF</p></td>');
		await editor.destroy();
	});

	it('row 13712 / reference-editor#15171: tbody th after td stays a header in the same column order', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tbody><tr><td>Body</td><th>Header</th></tr></tbody></table>');
		const table = firstTable(editor)!;
		const row = table.getChild(0) as model.Element;
		const first = row.getChild(0) as model.Element;
		const second = row.getChild(1) as model.Element;

		expect(first.getAttribute(TABLE_CELL_HEADER)).toBeUndefined();
		expect(second.getAttribute(TABLE_CELL_HEADER)).toBe(true);
		expect(editor.getData()).toBe(
			'<table><tr><td><p>Body</p></td><th scope="col"><p>Header</p></th></tr></table>',
		);
		await editor.destroy();
	});

	it('row 14671 / reference-editor#16730: cell properties can turn a mid-table body cell into a th cell', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>Chapter</p></td><td><p>Value</p></td></tr><tr><td><p>Subtotal</p></td><td><p>42</p></td></tr></table>',
		);
		selectCell(editor, 1, 0);

		refresh(editor);
		editor.execute('cellProperties', { header: true });

		const table = firstTable(editor)!;
		const secondRow = table.getChild(1) as model.Element;
		const firstCell = secondRow.getChild(0) as model.Element;
		expect(firstCell.getAttribute(TABLE_CELL_HEADER)).toBe(true);
		expect(editor.getData()).toBe(
			'<table><tr><td><p>Chapter</p></td><td><p>Value</p></td></tr><tr><th scope="row"><p>Subtotal</p></th><td><p>42</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 13684 / reference-editor#15120: opening a large table does not overflow the call stack', async () => {
		const editor = await TestEditor.create();
		const rows = Array.from({ length: 120 }, (_row, rowIndex) => {
			const cells = Array.from({ length: 6 }, (_cell, cellIndex) => `<td>R${rowIndex}C${cellIndex}</td>`).join('');
			return `<tr>${cells}</tr>`;
		}).join('');

		expect(() => editor.setData(`<table><tbody>${rows}</tbody></table>`)).not.toThrow();
		expect(editor.getData()).toContain('<td><p>R119C5</p></td>');
		await editor.destroy();
	});

	it('row 13400 / reference-editor#14694: decodes entity sequences in table cell id attributes without malformed output', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><th id="jy&gt;q">Header</th></tr></table>');

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		expect(cell.getAttribute('tableCellAttributes')).toMatchObject({ id: 'jy>q' });
		expect(editor.getData()).toBe('<table><tr><th id="jy>q" scope="col"><p>Header</p></th></tr></table>');
		await editor.destroy();
	});

	it('row 29047 / tinymce#7930: keeps Handlebars row-loop markers inside table output', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tbody>{{#each rows}}<tr><td>{{name}}</td></tr>{{/each}}</tbody></table>');

		const output = editor.getData();

		expect(output).toContain('{{#each rows}}');
		expect(output).toContain('{{/each}}');
		expect(output.indexOf('{{#each rows}}')).toBeGreaterThan(output.indexOf('<table'));
		expect(output.indexOf('{{/each}}')).toBeLessThan(output.indexOf('</table>'));
		expect(output).not.toMatch(/^\{\{#each rows\}\}/);
		await editor.destroy();
	});

	it('row 29037 / tinymce#7899: keeps allowed FreeMarker row wrappers inside table output', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'ftl-if', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);
		editor.setData('<table><tbody><ftl-if data-test="visible"><tr><td>${row.name}</td></tr></ftl-if></tbody></table>');

		const output = editor.getData();

		expect(output).toContain('<ftl-if data-test="visible">');
		expect(output).toContain('</ftl-if>');
		expect(output.indexOf('<ftl-if')).toBeGreaterThan(output.indexOf('<table'));
		expect(output.indexOf('</ftl-if>')).toBeLessThan(output.indexOf('</table>'));
		expect(output).not.toMatch(/^<ftl-if/);
		expect(output).toContain('${row.name}');
		await editor.destroy();
	});

	it('row 11384 / reference-editor#11657: preserves safe td and th attributes independently', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tbody><tr><th id="head" data-kind="header">H</th><td id="body" data-kind="body">D</td></tr></tbody></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tr><th id="head" data-kind="header" scope="col"><p>H</p></th><td id="body" data-kind="body"><p>D</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 14916 / reference-editor#17185: header cells serialize with scope attributes', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><tr><th>Top</th><th>Head</th></tr><tr><th>Side</th><td>Body</td></tr></table>');

		expect(editor.getData()).toBe(
			'<table><tr><th scope="col"><p>Top</p></th><th scope="col"><p>Head</p></th></tr><tr><th scope="row"><p>Side</p></th><td><p>Body</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('round-trips schema-registered block objects inside table cells without paragraph wrapping', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, TestBlockWidget]);
		editor.setData('<table><tr><td><p>A</p><figure></figure><figure></figure></td></tr></table>');

		const data = editor.getData();
		expect(data).toBe(
			'<table><tr><td><p>A</p><figure data-test-block="true"></figure><figure data-test-block="true"></figure></td></tr></table>',
		);

		editor.setData(data);
		expect(editor.getData()).toBe(data);
		await editor.destroy();
	});

	it('round-trips table border, caption-side, cell border, and colgroup widths', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table style="border:1px solid #999;caption-side:bottom"><colgroup><col style="width:40px"><col style="width:60px"></colgroup><caption>Cap</caption><tr><td style="border:2px solid red"><p>A</p></td><td><p>B</p></td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table style="border:1px solid #999;caption-side:bottom"><colgroup><col style="width:40px"><col style="width:60px"></colgroup><caption>Cap</caption><tr><td style="border:2px solid red"><p>A</p></td><td><p>B</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 12796 / reference-editor#13746: ignores zero-width table styles from Google Sheets paste', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<figure class="table" style="width:0px">' +
				'<table style="width:0px"><tr><td><p>A</p></td><td><p>B</p></td></tr></table>' +
				'</figure>',
		);

		const table = firstTable(editor)!;
		expect(table.getAttribute(TABLE_WIDTH)).toBeUndefined();
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		expect(editor.getData()).not.toContain('width:0');
		await editor.destroy();
	});

	it('row 12325 / reference-editor#12985: imports legacy table border attributes as visible border widths', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table border="10"><tr><td><p>A</p></td></tr></table>');
		editor.editing.forceRender();

		const table = firstTable(editor)!;
		const viewTable = editor.editing.mapper.toViewElement(table);
		expect(table.getAttribute(TABLE_BORDER)).toBe('10px solid');
		expect(viewTable?.getAttribute('style')).toContain('outline:10px solid');
		expect(editor.getData()).toBe('<table style="border:10px solid"><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 12326 / reference-editor#12986: table text-align style controls header cell alignment', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="text-align:center"><tr><th><p>H</p></th><td><p>D</p></td></tr></table>');
		editor.editing.forceRender();

		const table = firstTable(editor)!;
		const header = cellAt(table, 0, 0)!;
		const headerView = editor.editing.mapper.toViewElement(header);
		expect(table.getAttribute(TABLE_TEXT_ALIGN)).toBe('center');
		expect(headerView?.getAttribute('style')).toContain('text-align:center');
		expect(editor.getData()).toBe(
			'<table style="text-align:center"><tr><th scope="col"><p>H</p></th><td><p>D</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 12327 / reference-editor#12987: preserves inner table styles when the figure wrapper is styled', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<figure class="table" style="width:75%"><table style="height:75%;background-color:#ffeeaa"><tbody><tr><td>A cell</td></tr></tbody></table></figure>',
		);

		expect(editor.getData()).toBe(
			'<table style="width:75%;height:75%;background-color:#ffeeaa"><tr><td><p>A cell</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 12145 / reference-editor#12713: 1px table border changes are visible in the editing view', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);

		editor.execute('tableProperties', { border: '1px dashed red' });
		editor.editing.forceRender();

		const table = firstTable(editor)!;
		const viewTable = editor.editing.mapper.toViewElement(table);
		expect(table.getAttribute(TABLE_BORDER)).toBe('1px dashed red');
		expect(viewTable?.getAttribute('style')).toContain('outline:1px dashed red');
		expect(editor.getData()).toContain('border:1px dashed red');
		await editor.destroy();
	});

	it('row 13956 / reference-editor#15559: explicit top and left cell borders stay visible in the editing view', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		selectCell(editor, 1, 1);

		editor.execute('cellProperties', { border: '1px solid #000' });
		editor.editing.forceRender();

		const table = firstTable(editor)!;
		const cell = cellAt(table, 1, 1)!;
		const viewTable = editor.editing.mapper.toViewElement(table);
		const viewCell = editor.editing.mapper.toViewElement(cell);
		expect(viewTable?.getAttribute('style')).toContain('border-collapse:separate');
		expect(viewTable?.getAttribute('style')).toContain('border-spacing:0');
		expect(viewCell?.getAttribute('style')).toContain('border:1px solid #000');
		expect(editor.getData()).toContain('<td style="border:1px solid #000"><p>D</p></td>');
		await editor.destroy();
	});

	it('row 12147 / reference-editor#12717: table and cell border style none is preserved instead of cleared', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);

		editor.execute('tableProperties', { border: 'none' });
		editor.execute('cellProperties', { border: 'none' });

		const table = firstTable(editor)!;
		const cell = cellAt(table, 0, 0)!;
		expect(table.getAttribute(TABLE_BORDER)).toBe('none');
		expect(cell.getAttribute(TABLE_CELL_BORDER)).toBe('none');
		expect(editor.getData()).toContain('<table style="border:none">');
		expect(editor.getData()).toContain('<td style="border:none">');
		await editor.destroy();
	});

	it('row 14822 / reference-editor#17000: borderless tables keep stable editing dimensions when focused', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>Long content</p></td><td><p>More content</p></td></tr></table>');
		selectCell(editor, 0, 0);

		editor.execute('tableProperties', { border: 'none' });
		editor.editing.forceRender();

		const table = firstTable(editor)!;
		const viewTable = editor.editing.mapper.toViewElement(table)!;
		expect(table.getAttribute(TABLE_BORDER)).toBe('none');
		expect(viewTable.getAttribute('style')).toContain('border:none');
		expect(viewTable.getAttribute('style')).toContain('outline:1px solid transparent');
		expect(viewTable.getAttribute('style')).toContain('outline-offset:-1px');
		expect(editor.getData()).toContain('<table style="border:none">');
		await editor.destroy();
	});

	it('row 14808 / reference-editor#16979: selected cells with border none keep a visible editing outline', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		const table = firstTable(editor)!;
		const firstCell = cellAt(table, 0, 0)!;
		editor.model.change(writer => {
			writer.setAttribute(TABLE_CELL_BORDER, 'none', firstCell);
			writer.setAttribute(TABLE_CELL_SELECTED, true, firstCell);
		});

		const viewCell = editor.editing.mapper.toViewElement(firstCell)!;
		expect(viewCell.getAttribute('style')).toContain('border:none');
		expect(viewCell.getAttribute('style')).toContain('outline:1px solid');
		expect(viewCell.getAttribute('class')).toContain('editor-table-cell-selected');
		expect(editor.getData()).toContain('<td style="border:none"><p>A</p></td>');
		await editor.destroy();
	});

	it('row 14713 / reference-editor#16800: pasted border formatting is preserved for every table cell', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr>' +
				'<td style="border:1px solid red"><p>A</p></td>' +
				'<td style="border:2px dashed blue"><p>B</p></td>' +
				'</tr><tr>' +
				'<td style="border:3px dotted green"><p>C</p></td>' +
				'<td style="border:4px double black"><p>D</p></td>' +
				'</tr></table>',
		);

		const table = firstTable(editor)!;
		expect(cellAt(table, 0, 0)?.getAttribute(TABLE_CELL_BORDER)).toBe('1px solid red');
		expect(cellAt(table, 0, 1)?.getAttribute(TABLE_CELL_BORDER)).toBe('2px dashed blue');
		expect(cellAt(table, 1, 0)?.getAttribute(TABLE_CELL_BORDER)).toBe('3px dotted green');
		expect(cellAt(table, 1, 1)?.getAttribute(TABLE_CELL_BORDER)).toBe('4px double black');
		const data = editor.getData();
		expect(data).toContain('<td style="border:1px solid red"><p>A</p></td>');
		expect(data).toContain('<td style="border:2px dashed blue"><p>B</p></td>');
		expect(data).toContain('<td style="border:3px dotted green"><p>C</p></td>');
		expect(data).toContain('<td style="border:4px double black"><p>D</p></td>');
		await editor.destroy();
	});

	it('row 12281 / reference-editor#12916: clearing table width also removes stale column widths', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table style="width:20%"><colgroup><col style="width:50%"><col style="width:50%"></colgroup><tr><td><p>A</p></td><td><p>B</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		editor.execute('tableProperties', { width: null });

		const table = firstTable(editor)!;
		expect(table.getAttribute(TABLE_COLUMN_WIDTHS)).toBeUndefined();
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('row 11549 / reference-editor#11867: labels table widget editables in the editing view only', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><th><p>H</p></th></tr></table>');
		editor.editing.forceRender();

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const bodyCell = row.getChild(0) as model.Element;
		const headerCell = row.getChild(1) as model.Element;
		const bodyCellView = editor.editing.mapper.toViewElement(bodyCell);
		const headerCellView = editor.editing.mapper.toViewElement(headerCell);

		expect(bodyCellView?.getAttribute('aria-label')).toBe('Table cell, row 1 column 1');
		expect(headerCellView?.getAttribute('aria-label')).toBe('Table header cell, row 1 column 2');
		expect(editor.getData()).not.toContain('aria-label="Table cell');
		expect(editor.getData()).not.toContain('aria-label="Table header cell');
		await editor.destroy();
	});

	it('row 13482 / reference-editor#14826: counts rowspanned header cells when labeling following-row columns', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><th rowspan="2">Group</th><th>Head</th></tr><tr><td>Body</td></tr></table>');
		editor.editing.forceRender();

		const table = firstTable(editor)!;
		const secondRow = table.getChild(1) as model.Element;
		const bodyCell = secondRow.getChild(0) as model.Element;
		const bodyCellView = editor.editing.mapper.toViewElement(bodyCell);

		expect(bodyCellView?.getAttribute('aria-label')).toBe('Table cell, row 2 column 2');
		expect(editor.getData()).toBe(
			'<table><tr><th rowspan="2" scope="col"><p>Group</p></th><th scope="col"><p>Head</p></th></tr><tr><td><p>Body</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11254 / reference-editor#11470: keeps pasted table width and height styles on the table element', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="width:100%;height:100%"><tr><td><p>Cell</p></td></tr></table>');

		expect(editor.getData()).toBe('<table style="width:100%;height:100%"><tr><td><p>Cell</p></td></tr></table>');
		expect(editor.getData()).not.toContain('<figure');
		await editor.destroy();
	});

	it('row 11259 / reference-editor#11479: preserves allowed GHS attributes on colgroup and col elements', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /^(?:colgroup|col)$/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);

		editor.setData(
			'<table><colgroup data-group="g" class="cols">' +
				'<col data-col="a" class="first" style="width:40px">' +
				'<col data-col="b" style="background-color:red;width:60px">' +
				'</colgroup><tr><td><p>A</p></td><td><p>B</p></td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table><colgroup data-group="g" class="cols">' +
				'<col data-col="a" class="first" style="width:40px">' +
				'<col data-col="b" style="background-color:red;width:60px">' +
				'</colgroup><tr><td><p>A</p></td><td><p>B</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11289 / reference-editor#11529: imports Word cell paragraph alignment as editable table-cell alignment', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<table><tr><td><p style="text-align:right">Right</p></td><td><p align="center">Center</p></td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tr><td style="text-align:right"><p>Right</p></td><td style="text-align:center"><p>Center</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11508 / reference-editor#11814: imports spaced Word table margins as left table alignment', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table style="margin-left: 0in; margin-right: auto"><tr><td><p>A</p></td></tr></table>');

		expect(editor.getData()).toBe(
			'<table style="margin-left:0;margin-right:auto"><tr><td><p>A</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11293 / reference-editor#11536: preserves mixed th and td cells inside tbody', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><tbody><tr><th>Header</th></tr><tr><td>Body</td></tr></tbody></table>');

		expect(editor.getData()).toBe(
			'<table><tr><th scope="col"><p>Header</p></th></tr><tr><td><p>Body</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 10830 / reference-editor#10893: upcasts native table>caption markup for backward compatibility', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><caption>Legacy caption</caption><tr><td><p>A</p></td></tr></table>');

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = table.getChild(0) as model.Element;
		expect(caption.name).toBe('tableCaption');
		expect(
			textChildren(caption)
				.map(child => child.data)
				.join(''),
		).toBe('Legacy caption');
		expect(editor.getData()).toBe('<table><caption>Legacy caption</caption><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 14492 / reference-editor#16438: table captions are focusable in the editing view', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><caption>Keyboard caption</caption><tr><td><p>A</p></td></tr></table>');

		const table = firstTable(editor)!;
		const caption = table.getChild(0) as model.Element;
		const viewCaption = editor.editing.mapper.toViewElement(caption);
		expect(viewCaption?.name).toBe('caption');
		expect(viewCaption?.getAttribute('class')).toContain('editor-table-caption');
		expect(viewCaption?.getAttribute('aria-label')).toBe('Table caption');
		expect(viewCaption?.getAttribute('tabindex')).toBe('0');
		expect(editor.getData()).toBe('<table><caption>Keyboard caption</caption><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 14913 / reference-editor#17179: focused table widgets reference their caption for screen readers', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><caption>Screen reader caption</caption><tr><td><p>A</p></td></tr></table>');

		const table = firstTable(editor)!;
		const caption = table.getChild(0) as model.Element;
		const viewTable = editor.editing.mapper.toViewElement(table);
		const viewCaption = editor.editing.mapper.toViewElement(caption);
		const captionId = viewCaption?.getAttribute('id');

		expect(viewTable?.name).toBe('table');
		expect(viewCaption?.name).toBe('caption');
		expect(captionId).toMatch(/^editor-table-caption-/);
		expect(viewTable?.getAttribute('aria-describedby')).toBe(captionId);
		expect(editor.getData()).toBe(
			'<table><caption>Screen reader caption</caption><tr><td><p>A</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 10829 / reference-editor#10892: downcasts table captions as direct table children', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('toggleTableCaption', { text: 'Data caption', position: 'top' });

		expect(editor.getData()).toBe(
			'<table><caption>Data caption</caption><tr><td><p>A</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 29760 / tinymce#9747: table class is preserved when captions are toggled', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table class="custom-table" data-source="source"><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('toggleTableCaption', { text: 'Data caption' });

		expect(editor.getData()).toBe(
			'<table class="custom-table" data-source="source" style="caption-side:bottom"><caption>Data caption</caption><tr><td><p>A</p></td></tr></table><p></p>',
		);

		editor.execute('toggleTableCaption');

		expect(editor.getData()).toBe(
			'<table class="custom-table" data-source="source" style="caption-side:bottom"><tr><td><p>A</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 10833 / reference-editor#10896: preserves safe attributes on native table captions', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<table><caption id="summary" class="lead" data-note="1" aria-label="Summary caption" onclick="alert(1)" style="color:red">Cap</caption><tr><td><p>A</p></td></tr></table>',
		);

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = table.getChild(0) as model.Element;
		expect(caption.name).toBe('tableCaption');
		expect(caption.getAttribute(TABLE_CAPTION_ATTRIBUTES)).toEqual({
			id: 'summary',
			class: 'lead',
			'data-note': '1',
			'aria-label': 'Summary caption',
			style: 'color:red',
		});
		expect(editor.getData()).toBe(
			'<table><caption id="summary" class="lead" data-note="1" aria-label="Summary caption" style="color:red">Cap</caption><tr><td><p>A</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 11186 / row 11187 / reference-editor#11378/#11379: plain table output preserves safe GHS-like table descendant attributes', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [
						{ name: /^(?:caption|tbody|thead|tr|td|th)$/, attributes: true, classes: true, styles: true },
					],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);

		editor.setData(
			'<table><caption data-test="123" class="monthly" aria-label="Monthly savings">Monthly savings</caption>' +
				'<tbody data-section="body" class="body-section"><tr data-row="1"><th data-head="1"><p>Month</p></th>' +
				'<td data-cell="2" class="amount"><p>$10</p></td></tr></tbody></table>',
		);

		expect(editor.getData()).toBe(
			'<table><caption data-test="123" class="monthly" aria-label="Monthly savings">Monthly savings</caption>' +
				'<tbody data-section="body" class="body-section"><tr data-row="1"><th data-head="1" scope="col"><p>Month</p></th>' +
				'<td data-cell="2" class="amount"><p>$10</p></td></tr></tbody></table>',
		);
		await editor.destroy();
	});

	it('round-trips table cell text alignment from inline td styles (#1620 corpus replay)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td style="text-align:center"><p>Centered</p></td></tr></table>');

		const data = editor.getData();
		expect(data).toBe('<table><tr><td style="text-align:center"><p>Centered</p></td></tr></table>');

		editor.setData(data);
		expect(editor.getData()).toBe(data);
		await editor.destroy();
	});

	it('row 10915 / reference-editor#10998: explicit middle vertical alignment is serialized on cells', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('cellProperties', { verticalAlignment: 'middle' });

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		expect(cell.getAttribute(TABLE_CELL_VERTICAL_ALIGNMENT)).toBe('middle');
		expect(editor.getData()).toBe('<table><tr><td style="vertical-align:middle"><p>A</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('row 10916 / reference-editor#11000: preserves safe tbody attributes when GHS is enabled', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'tbody', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);

		editor.setData(
			'<table><tbody dir="ltr" align="right" valign="bottom" class="grs xmp" lang="en"><tr><td><p>Cell</p></td></tr></tbody></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tbody dir="ltr" align="right" valign="bottom" class="grs xmp" lang="en"><tr><td><p>Cell</p></td></tr></tbody></table>',
		);
		await editor.destroy();
	});

	it('row 10919 / reference-editor#11003: preserves safe row and cell attributes when GHS is enabled', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /^(?:tr|td)$/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);

		editor.setData(
			'<table><tr lang="de" data-row="1"><td lang="en" data-cell="2"><p>Example</p></td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tr lang="de" data-row="1"><td lang="en" data-cell="2"><p>Example</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('omits invalid negative and infinite table border values during upcast (#19896)', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table border="Infinity"><tr><td>foo</td><td>bar</td></tr></table>');
		expect(editor.getData()).toBe('<table><tr><td><p>foo</p></td><td><p>bar</p></td></tr></table>');

		editor.setData('<table border="-10"><tr><td>foo</td><td>bar</td></tr></table>');
		expect(editor.getData()).toBe('<table><tr><td><p>foo</p></td><td><p>bar</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 14889 / reference-editor#17128: table data without captions stays a plain table, not a figure wrapper', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><tr><td><p>Cell</p></td></tr></table>');

		expect(editor.getData()).toBe('<table><tr><td><p>Cell</p></td></tr></table>');
		expect(editor.getData()).not.toContain('<figure');
		await editor.destroy();
	});

	it('inserts a 2x3 table and places selection in the first cell', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		editor.execute('insertTable', { rows: 2, columns: 3 });

		expect(editor.getData()).toBe(
			'<p>Before</p><table><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 14901 / reference-editor#17152: inserting a block table preserves pending font attributes for typing in the inserted widget', async () => {
		const { FontEditing } = await import('../../font/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, Table, FontEditing]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute('fontFamily', { value: 'Georgia, serif' });
		editor.execute('fontSize', { value: '20px' });

		editor.execute('insertTable', { rows: 1, columns: 1 });

		expect(editor.model.selection.getAttribute('fontFamily')).toBe('Georgia, serif');
		expect(editor.model.selection.getAttribute('fontSize')).toBe('20px');
		await editor.destroy();
	});

	it('row 12875 / reference-editor#13870: inserting a table over a selection containing an HTML embed does not crash', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HtmlEmbed, Table]);
		editor.setData(`${wrapHtmlEmbedMarkup('<p>Raw preview</p>')}<p>Lorem ipsum 1</p><p>Lorem ipsum 2</p>`);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

		expect(() => editor.execute('insertTable', { rows: 2, columns: 2 })).not.toThrow();
		expect(editor.getData()).toContain('<table>');
		await editor.destroy();
	});

	it('row 12216 / reference-editor#12812: figure table wrapper width is not overwritten by inner table width', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<figure class="table" style="width:75%"><table style="width:100%"><tbody><tr><td>A cell</td></tr></tbody></table></figure>',
		);

		expect(editor.getData()).toContain('width:75%');
		expect(editor.getData()).not.toContain('width:100%;width:75%');
		expect(editor.getData()).not.toContain('style="width:100%"><tr>');
		await editor.destroy();
	});

	it('row 12212 / reference-editor#12808: inserted tables apply configured default table properties', async () => {
		const editor = await TestEditor.create({
			table: {
				tableProperties: {
					defaultProperties: {
						width: '75%',
						alignment: 'center',
						borderStyle: 'solid',
						borderWidth: '1px',
						borderColor: '#123456',
					},
				},
			},
		});
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		editor.execute('insertTable', { rows: 1, columns: 1 });

		expect(editor.getData()).toContain(
			'<table style="width:75%;border:1px solid #123456;margin-left:auto;margin-right:auto">',
		);
		await editor.destroy();
	});

	it('row 13938 / reference-editor#15535: center table alignment serializes auto side margins for external display', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = firstTable(editor)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(table, 0)));

		editor.execute('tableProperties', { alignment: 'center' });

		const data = editor.getData();
		expect(data).toContain('margin-left:auto;margin-right:auto');
		expect(data).not.toContain('float:left');
		await editor.destroy();
	});

	it('row 15446 / reference-editor#18255: table defaults consumed by table conversion do not leak into GHS attributes', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /^(table|td)$/i, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, Table],
		);

		editor.setData(
			'<table style="float:none"><tr>' +
				'<td style="text-align:left;vertical-align:middle"><p>A</p></td>' +
				'<td><p>B</p></td>' +
				'</tr></table>',
		);
		const table = firstTable(editor)!;
		const row = table.getChild(0) as model.Element;
		const firstCell = row.getChild(0) as model.Element;

		expect(table.hasAttribute(TABLE_ATTRIBUTES_ATTRIBUTE)).toBe(false);
		expect(firstCell.getAttribute(TABLE_CELL_ALIGNMENT)).toBe('left');
		expect(firstCell.hasAttribute(TABLE_CELL_ATTRIBUTES_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).not.toContain('float:none');
		expect(editor.getData()).not.toContain('htmlAttributes');
		await editor.destroy();
	});

	it('row 15448 / reference-editor#18258: centered layout tables remain centered after setData/getData round-trip', async () => {
		const editor = await TestEditor.create();
		const html =
			'<table class="table layout-table ck-table-resized" style="margin-left:auto;margin-right:auto;width:500px" role="presentation">' +
			'<colgroup><col style="width:50%"><col style="width:50%"></colgroup>' +
			'<tr><td><p></p></td><td><p></p></td></tr></table>';

		editor.setData(html);
		const table = firstTable(editor)!;
		expect(table.getAttribute(TABLE_LAYOUT)).toBe('layout');
		expect(table.getAttribute(TABLE_ALIGNMENT)).toBe('center');
		expect(editor.getData()).toContain('margin-left:auto;margin-right:auto');

		editor.setData(editor.getData());
		const reloaded = firstTable(editor)!;
		expect(reloaded.getAttribute(TABLE_LAYOUT)).toBe('layout');
		expect(reloaded.getAttribute(TABLE_ALIGNMENT)).toBe('center');
		expect(editor.getData()).toContain('margin-left:auto;margin-right:auto');
		await editor.destroy();
	});

	it('inserts a sibling table instead of nesting when selection is inside a cell', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		editor.execute('insertTable', { rows: 1, columns: 1 });
		selectCell(editor, 0, 0);
		editor.execute('insertTable', { rows: 1, columns: 1 });

		expect(editor.getData()).toBe(
			'<p>Before</p><table><tr><td><p></p></td></tr></table><table><tr><td><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 11991 / reference-editor#12509: inserts a table at the caret in a paragraph with multiple soft breaks', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HardBreak, Table]);
		editor.setData('<p><br><br><br><br></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));

		editor.execute('insertTable', { rows: 1, columns: 1 });

		expect(editor.getData()).toBe('<p><br><br></p><table><tr><td><p></p></td></tr></table><p><br><br></p>');
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect((root.getChild(1) as model.Element).name).toBe('table');
		expect((root.getChild(2) as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 10698 / reference-editor#10710 disables insert table when a block widget is selected', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, TestBlockWidget]);
		editor.setData('<p>Before</p><figure></figure><p>After</p>');
		const widget = editor.model.getRoot('main')!.getChild(1) as model.Element;
		const command = editor.commands.get('insertTable')!;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(widget)));
		command.refresh();

		expect(editor.model.selection.getSelectedElement()).toBe(widget);
		expect(command.isEnabled).toBe(false);
		editor.execute('insertTable', { rows: 1, columns: 1 });
		expect(editor.getData()).toBe('<p>Before</p><figure data-test-block="true"></figure><p>After</p>');

		await editor.destroy();
	});

	it('inserts and deletes rows and columns around the selected cell', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('insertTableRowBelow');
		refresh(editor);
		editor.execute('insertTableColumnRight');

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p></td><td><p></p></td><td><p>B</p></td></tr><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);

		refresh(editor);
		editor.execute('deleteTableColumn');
		refresh(editor);
		editor.execute('deleteTableRow');
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('decrements covering rowspan when deleting a row covered by a span from above', async () => {
		// Row 0: cell with rowspan=2 covers row 1 in column 0.
		// Deleting row 1 must decrement the rowspan to 1, not leave rowspan=2 dangling.
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td rowspan="2"><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td></tr></table>',
		);
		selectCell(editor, 1, 0);

		refresh(editor);
		editor.execute('deleteTableRow');

		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('decrements covering colspan when deleting a column covered by a span from the left', async () => {
		// Row 0: cell with colspan=2 covers columns 0 and 1; cell B is column 2.
		// Row 1: C=col0, D=col1, E=col2.
		// Deleting column 1 (selecting D in row 1) must shrink the colspan to 1,
		// remove D, and leave A spanning only column 0.
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td colspan="2"><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td><td><p>E</p></td></tr></table>',
		);
		selectCell(editor, 1, 1);

		refresh(editor);
		editor.execute('deleteTableColumn');

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>E</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('removes rows made empty by deleting a column after a row-spanning merge (#1543)', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td><td><p>C</p></td></tr><tr><td><p>D</p></td><td><p>E</p></td><td><p>F</p></td></tr></table>',
		);

		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
		refresh(editor);
		editor.execute('mergeTableCells');
		expect(editor.getData()).toBe(
			'<table><tr><td colspan="2" rowspan="2"><p>A</p><p>B</p><p>D</p><p>E</p></td><td><p>C</p></td></tr><tr><td><p>F</p></td></tr></table><p></p>',
		);

		selectCell(editor, 0, 1);
		refresh(editor);
		editor.execute('deleteTableColumn');

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p><p>B</p><p>D</p><p>E</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('selects a rectangular cell range, merges it, then splits it', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
		refresh(editor);
		editor.execute('mergeTableCells');

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		expect(cell.getAttribute(TABLE_CELL_COLSPAN)).toBe(2);
		expect(cell.getAttribute(TABLE_CELL_ROWSPAN)).toBe(2);
		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p><p>B</p><p>C</p><p>D</p></td></tr></table><p></p>',
		);

		refresh(editor);
		editor.execute('splitTableCell');
		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p><p>B</p><p>C</p><p>D</p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 13376 / reference-editor#14658: splitting one spanned cell in a 7x2 table does not split unrelated cells', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table>' +
				'<tr><td rowspan="2"><p>A</p></td><td><p>B1</p></td></tr>' +
				'<tr><td><p>B2</p></td></tr>' +
				'<tr><td><p>C1</p></td><td><p>C2</p></td></tr>' +
				'<tr><td><p>D1</p></td><td><p>D2</p></td></tr>' +
				'<tr><td><p>E1</p></td><td><p>E2</p></td></tr>' +
				'<tr><td><p>F1</p></td><td><p>F2</p></td></tr>' +
				'<tr><td><p>G1</p></td><td><p>G2</p></td></tr>' +
				'</table>',
		);

		selectCell(editor, 0, 0);
		refresh(editor);
		editor.execute('splitTableCell');

		expect(editor.getData()).toBe(
			'<table>' +
				'<tr><td><p>A</p></td><td><p>B1</p></td></tr>' +
				'<tr><td><p></p></td><td><p>B2</p></td></tr>' +
				'<tr><td><p>C1</p></td><td><p>C2</p></td></tr>' +
				'<tr><td><p>D1</p></td><td><p>D2</p></td></tr>' +
				'<tr><td><p>E1</p></td><td><p>E2</p></td></tr>' +
				'<tr><td><p>F1</p></td><td><p>F2</p></td></tr>' +
				'<tr><td><p>G1</p></td><td><p>G2</p></td></tr>' +
				'</table><p></p>',
		);
		await editor.destroy();
	});

	it('row 11408 / reference-editor#11696: restores per-cell styles after merge followed by split', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="background-color:red"><p>A</p></td><td style="background-color:blue"><p>B</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		refresh(editor);
		editor.execute('mergeTableCells');
		refresh(editor);
		editor.execute('splitTableCell');

		expect(editor.getData()).toBe(
			'<table><tr><td style="background-color:red"><p>A</p><p>B</p></td><td style="background-color:blue"><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('applies table properties, cell properties, column width, caption, and layout/plain-output flags', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('tableProperties', { width: '100%', alignment: 'center', border: '2px solid #123' });
		refresh(editor);
		editor.execute('cellProperties', {
			width: '80px',
			background: '#ffeeaa',
			border: '1px solid #456',
			header: true,
		});
		refresh(editor);
		editor.execute('resizeTableColumn', { width: '120px', column: 1 });
		refresh(editor);
		editor.execute('toggleTableCaption', { text: 'Cap', position: 'bottom' });
		refresh(editor);
		editor.execute('tableProperties', { layout: 'layout', plainOutput: true });

		expect(editor.getData()).toBe(
			'<table style="width:100%;border:2px solid #123;caption-side:bottom;margin-left:auto;margin-right:auto" class="editor-layout-table editor-table-plain-output" role="presentation" aria-label="Plain output table"><colgroup><col><col style="width:120px"></colgroup><caption>Cap</caption><tr><td style="border:1px solid #456;width:80px;background-color:#ffeeaa"><p>A</p></td><td><p>B</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 12109 / reference-editor#12662: table width and height edited in write mode remain visible in read-only mode', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('tableProperties', { width: '540px', height: '220px' });
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.isReadOnly = true;
		editor.editing.forceRender();
		const viewTable = editor.editing.mapper.toViewElement(table);

		expect(editor.getData()).toBe('<table style="width:540px;height:220px"><tr><td><p>A</p></td></tr></table><p></p>');
		expect(viewTable?.getAttribute('style')).toContain('width:540px');
		expect(viewTable?.getAttribute('style')).toContain('height:220px');
		await editor.destroy();
	});

	it('row 12110 / reference-editor#12663: table alignment edited in write mode remains visible in read-only mode', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="width:640px"><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('tableProperties', { alignment: 'right' });
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.isReadOnly = true;
		editor.editing.forceRender();
		const viewTable = editor.editing.mapper.toViewElement(table);

		expect(editor.getData()).toBe(
			'<table style="width:640px;margin-left:auto;margin-right:0"><tr><td><p>A</p></td></tr></table><p></p>',
		);
		expect(viewTable?.getAttribute('style')).toContain('margin-left:auto');
		expect(viewTable?.getAttribute('style')).toContain('margin-right:0');
		await editor.destroy();
	});

	it('centers plain-output tables by default (#17888)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('tableProperties', { layout: 'layout', plainOutput: true });

		expect(editor.getData()).toContain('style="margin-left:auto;margin-right:auto"');
		expect(editor.getData()).toContain('class="editor-layout-table editor-table-plain-output"');
		await editor.destroy();
	});

	it('row 12461 / reference-editor#13164: plain-output tables still serialize after column resize', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('tableProperties', { layout: 'layout', plainOutput: true });
		refresh(editor);
		editor.execute('resizeTableColumn', { column: 1, width: '140px' });

		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toContain('class="editor-layout-table editor-table-plain-output"');
		expect(editor.getData()).toContain('<colgroup><col><col style="width:140px"></colgroup>');
		await editor.destroy();
	});

	it('round-trips table background color from saved data (#18803)', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table style="background-color:#ffeeaa"><tr><td><p>A</p></td></tr></table>');
		const data = editor.getData();
		editor.setData(data);

		expect(data).toContain('background-color:#ffeeaa');
		expect(editor.getData()).toContain('background-color:#ffeeaa');
		await editor.destroy();
	});

	it('switching to layout table converts header cells to data cells (#19553)', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><th><p>H</p></th><th><p>H2</p></th></tr><tr><td><p>A</p></td><td><p>B</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('tableProperties', { layout: 'layout', plainOutput: true });

		expect(editor.getData()).toContain('class="editor-layout-table editor-table-plain-output"');
		expect(editor.getData()).not.toContain('<th');
		expect(editor.getData()).toContain('<td><p>H</p></td>');
		await editor.destroy();
	});

	it('selectTableCells clamps out-of-range coordinates and merges safely', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('selectTableCells', { fromRow: -1, fromColumn: -1, toRow: 9, toColumn: 9 });
		refresh(editor);
		editor.execute('mergeTableCells');

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p><p>B</p><p>C</p><p>D</p></td></tr></table><p></p>',
		);
		expect(editor.getData()).not.toContain('colspan="2"');
		expect(editor.getData()).not.toContain('rowspan="2"');
		await editor.destroy();
	});

	it('mergeTableCells preserves nested paragraph children when merging', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
		refresh(editor);
		editor.execute('mergeTableCells');

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p><p>B</p><p>C</p><p>D</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 15095 / reference-editor#17556: merged cells plus first-column headers round-trip without phantom rows or columns', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table>' +
				'<tr><td><p>r1c1</p></td><td><p>r1c2</p></td><td><p>r1c3</p></td></tr>' +
				'<tr><td><p>r2c1</p></td><td><p>r2c2</p></td><td><p>r2c3</p></td></tr>' +
				'<tr><td><p>r3c1</p></td><td><p>r3c2</p></td><td><p>r3c3</p></td></tr>' +
				'<tr><td><p>r4c1</p></td><td><p>r4c2</p></td><td><p>r4c3</p></td></tr>' +
				'</table>',
		);
		selectCell(editor, 1, 1);
		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 1, fromColumn: 1, toRow: 2, toColumn: 2 });
		refresh(editor);
		editor.execute('mergeTableCells');
		refresh(editor);
		editor.execute('selectTableColumn', { column: 0 });
		refresh(editor);
		editor.execute('cellProperties', { header: true });

		const data = editor.getData();
		editor.setData(data);
		const table = firstTable(editor)!;

		expect([...table.getChildren()]).toHaveLength(4);
		expect(data).toContain('colspan="2" rowspan="2"');
		expect(data.match(/<tr>/g)).toHaveLength(4);
		expect(data).not.toContain('<tr></tr><tr></tr>');
		expect(editor.getData()).toBe(data);
		await editor.destroy();
	});

	it('row 10766 / reference-editor#10806: merging cells preserves column-width realignment metadata', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><colgroup><col style="width:40px"><col style="width:60px"></colgroup><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(table.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['40px', '60px']);

		selectCell(editor, 0, 0);
		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		refresh(editor);
		editor.execute('mergeTableCells');

		expect(table.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['40px', '60px']);
		expect(editor.getData()).toContain('<colgroup><col style="width:40px"><col style="width:60px"></colgroup>');
		expect(editor.getData()).toContain('<td colspan="2"><p>A</p><p>B</p></td>');
		await editor.destroy();
	});

	it('row 10792 / reference-editor#10847: right-aligned very wide tables keep width and avoid float-based layout', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="width:2700px"><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));

		editor.execute('tableProperties', { alignment: 'right' });

		const data = editor.getData();
		expect(data).toContain('width:2700px');
		expect(data).toContain('margin-left:auto');
		expect(data).not.toContain('float:right');
		await editor.destroy();
	});

	it('row 10808 / reference-editor#10867: table properties can align the table block left', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="width:640px"><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));

		editor.execute('tableProperties', { alignment: 'left' });

		const data = editor.getData();
		expect(data).toContain('width:640px');
		expect(data).toContain('margin-left:0');
		expect(data).toContain('margin-right:auto');
		expect(data).not.toContain('float:left');
		await editor.destroy();
	});

	it('row 10795 / reference-editor#10852: table cell left/right alignment is not reversed in RTL content', async () => {
		const editor = await TestEditor.create({ language: { contentLanguage: 'ar' } });
		editor.setData('<table><tr><td><p>مرحبا</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('cellProperties', { alignment: 'left' });
		expect(editor.getData()).toContain('text-align:left');

		editor.execute('cellProperties', { alignment: 'right' });
		expect(editor.getData()).toContain('text-align:right');
		await editor.destroy();
	});

	it('mergeTableCells ignores non-rectangular selections', async () => {
		const editor = await TestEditor.create();
		const source =
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>';
		editor.setData(source);
		expect(editor.getData()).toBe(source);

		const table = [...editor.model.getRoot('main')!.getChildren()].find(
			child => child instanceof model.Element && child.name === 'table',
		) as model.Element;
		expect(table).toBeDefined();
		const row0 = table.getChild(0) as model.Element;
		const row1 = table.getChild(1) as model.Element;
		const cell01 = row0.getChild(1) as model.Element;
		const cell10 = row1.getChild(0) as model.Element;
		const cell11 = row1.getChild(1) as model.Element;

		refresh(editor);
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(table, 0));
			writer.setAttribute(TABLE_CELL_SELECTED, true, cell01);
			writer.setAttribute(TABLE_CELL_SELECTED, true, cell10);
			writer.setAttribute(TABLE_CELL_SELECTED, true, cell11);
		});
		editor.execute('mergeTableCells');

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('selectTableCells with clear removes only the current selection', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);

		selectCell(editor, 0, 0);
		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
		refresh(editor);

		const table = [...editor.model.getRoot('main')!.getChildren()].find(
			child => child instanceof model.Element && child.name === 'table',
		) as model.Element;
		const selectedBefore = [...table.getChildren()].flatMap(row =>
			[...(row as model.Element).getChildren()]
				.filter((cell): cell is model.Element => cell instanceof model.Element)
				.map(cell => (cell.getAttribute(TABLE_CELL_SELECTED) === true ? cell.name : undefined)),
		);
		expect(selectedBefore.filter(Boolean)).toHaveLength(4);

		refresh(editor);
		editor.execute('selectTableCells', { clear: true });
		refresh(editor);

		const selectedAfter = [...table.getChildren()].flatMap(row =>
			[...(row as model.Element).getChildren()]
				.filter((cell): cell is model.Element => cell instanceof model.Element)
				.map(cell => (cell.getAttribute(TABLE_CELL_SELECTED) === true ? cell.name : undefined)),
		);
		expect(selectedAfter.filter(Boolean)).toHaveLength(0);

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('selects whole rows/columns and toggles the first row as table headers', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		selectCell(editor, 1, 1);

		refresh(editor);
		editor.execute('selectTableRow');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const rows = [...table.getChildren()] as model.Element[];
		expect([...rows[1]!.getChildren()].every(cell => cell.getAttribute(TABLE_CELL_SELECTED) === true)).toBe(true);

		refresh(editor);
		editor.execute('selectTableColumn', { column: 0 });
		expect((rows[0]!.getChild(0) as model.Element).getAttribute(TABLE_CELL_SELECTED)).toBe(true);
		expect((rows[1]!.getChild(0) as model.Element).getAttribute(TABLE_CELL_SELECTED)).toBe(true);
		expect((rows[0]!.getChild(1) as model.Element).getAttribute(TABLE_CELL_SELECTED)).toBeUndefined();

		refresh(editor);
		editor.execute('toggleTableHeaderRow', { header: true });
		expect(editor.getData()).toBe(
			'<table><tr><th scope="col"><p>A</p></th><th scope="col"><p>B</p></th></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('Tab navigates cells and appends a row from the final cell', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Tab' }));
		expect(
			((editor.model.selection.getFirstPosition()?.parent as model.Element).parent as model.Element).name,
		).toBe(TABLE_CELL);
		const secondCell = (editor.model.selection.getFirstPosition()?.parent as model.Element).parent as model.Element;
		expect(textChildren(secondCell.getChild(0) as model.Element)[0]?.data).toBe('B');

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Tab' }));
		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 12807 / reference-editor#13764: table config can prevent Tab from appending a row from the final cell', async () => {
		const editor = await TestEditor.create({ table: { allowTabToAddRow: false } });
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 1);

		const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		const selectedCell = (editor.model.selection.getFirstPosition()?.parent as model.Element).parent as model.Element;
		expect(textChildren(selectedCell.getChild(0) as model.Element)[0]?.data).toBe('B');
		await editor.destroy();
	});

	it('row 12144 / reference-editor#12712: inserted table rows and columns retain pasted cell border styles', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="border:1pt solid #000000"><p>A</p></td><td style="border:1pt solid #000000"><p>B</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('insertTableRowBelow');
		refresh(editor);
		editor.execute('insertTableColumnRight');

		expect(editor.getData()).toBe(
			'<table><tr><td style="border:1pt solid #000000"><p>A</p></td><td style="border:1pt solid #000000"><p></p></td><td style="border:1pt solid #000000"><p>B</p></td></tr><tr><td style="border:1pt solid #000000"><p></p></td><td style="border:1pt solid #000000"><p></p></td><td style="border:1pt solid #000000"><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 13506 / reference-editor#14862: inserted table rows inherit text style attributes for subsequent typing', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, InlineStyleSchemaPlugin]);
		editor.setData('<table><tr><td><p>Styled</p></td></tr></table>');
		const table = firstTable(editor)!;
		const cell = cellAt(table, 0, 0)!;
		const paragraph = cell.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setAttribute('fontFamily', 'Georgia, serif', writer.createRangeOn(text));
			writer.setAttribute('fontSize', '18px', writer.createRangeOn(text));
			writer.setAttribute('fontColor', '#008000', writer.createRangeOn(text));
			writer.setAttribute('bold', true, writer.createRangeOn(text));
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute('insertTableRowBelow');

		expect(editor.model.selection.getAttribute('fontFamily')).toBe('Georgia, serif');
		expect(editor.model.selection.getAttribute('fontSize')).toBe('18px');
		expect(editor.model.selection.getAttribute('fontColor')).toBe('#008000');
		expect(editor.model.selection.getAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('post-fixer restores empty table rows/cells to a valid editable shape', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(table));
		});

		expect(editor.getData()).toBe('<table><tr><td><p></p></td></tr></table>');
		await editor.destroy();
	});

	it('resizeTableColumn sets width on the anchored target column once per anchor cell', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td colspan="2"><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td><td><p>E</p></td></tr></table>',
		);
		selectCell(editor, 0, 1);

		refresh(editor);
		editor.execute('resizeTableColumn', { width: '80px' });

		expect(editor.getData()).toContain('<colgroup><col><col><col style="width:80px"></colgroup>');
		expect(editor.getData()).toContain('<td colspan="2"><p>A</p></td>');
		expect(editor.getData()).toContain('<td><p>B</p></td>');
		expect(editor.getData()).toContain('<td><p>C</p></td>');
		expect(editor.getData()).toContain('<td><p>D</p></td>');
		expect(editor.getData()).toContain('<td><p>E</p></td>');
		await editor.destroy();
	});

	it('resizeTableColumn can target a specific column index independent of selection', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		selectCell(editor, 1, 1);

		refresh(editor);
		editor.execute('resizeTableColumn', { column: 0, width: '80px' });

		expect(editor.getData()).toContain('<colgroup><col style="width:80px"></colgroup>');
		expect(editor.getData()).toContain('<td><p>A</p></td>');
		expect(editor.getData()).toContain('<td><p>C</p></td>');
		expect(editor.getData()).not.toContain('<td style="width:80px"><p>B</p></td>');
		await editor.destroy();
	});

	it('row 13507 / reference-editor#14863: resizeTableColumn can resize any column before resizing the last column', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td><td><p>C</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('resizeTableColumn', { column: 0, width: '40px' });
		editor.execute('resizeTableColumn', { column: 1, width: '60px' });

		expect(editor.getData()).toContain(
			'<colgroup><col style="width:40px"><col style="width:60px"></colgroup>',
		);
		await editor.destroy();
	});

	it('row 14384 / reference-editor#16249: resizing one table column does not make other tables responsive to viewport resize', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A1</p></td><td><p>B1</p></td></tr></table><table><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('resizeTableColumn', { column: 0, width: '120px' });
		window.dispatchEvent(new Event('resize'));

		const data = editor.getData();
		expect(data).toContain(
			'<table><colgroup><col style="width:120px"></colgroup><tr><td><p>A1</p></td><td><p>B1</p></td></tr></table>',
		);
		expect(data).toContain('<table><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>');
		expect(data.match(/<colgroup>/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 11455 / reference-editor#11752: resizeTableColumn seeds colgroup widths from pasted cell widths', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="width:40px"><p>A</p></td><td style="width:60px"><p>B</p></td></tr></table>',
		);
		selectCell(editor, 0, 1);

		refresh(editor);
		editor.execute('resizeTableColumn', { width: '80px' });

		expect(editor.getData()).toContain(
			'<colgroup><col style="width:40px"><col style="width:80px"></colgroup>',
		);
		expect(editor.getData()).toContain('<td style="width:40px"><p>A</p></td>');
		expect(editor.getData()).not.toContain('<td style="width:60px"><p>B</p></td>');
		await editor.destroy();
	});

	it('row 13511 / reference-editor#14868: preserves absolute pt colgroup widths pasted from spreadsheets', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><colgroup><col style="width:30pt"><col style="width:70pt"></colgroup><tr><td>a</td><td>b</td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table><colgroup><col style="width:30pt"><col style="width:70pt"></colgroup><tr><td><p>a</p></td><td><p>b</p></td></tr></table>',
		);
		expect(editor.getData()).not.toContain('width:30%');
		expect(editor.getData()).not.toContain('width:70%');
		await editor.destroy();
	});

	it('row 11555 / reference-editor#11878: resizeTableColumn does not throw when every row is a header row', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><th><p>A</p></th><th><p>B</p></th></tr><tr><th><p>C</p></th><th><p>D</p></th></tr></table>',
		);
		selectCell(editor, 1, 1);

		refresh(editor);
		expect(() => editor.execute('resizeTableColumn', { column: 1, width: '120px' })).not.toThrow();

		expect(editor.getData()).toContain('<colgroup><col><col style="width:120px"></colgroup>');
		expect(editor.getData()).toContain('<th scope="col"><p>A</p></th>');
		expect(editor.getData()).toContain('<th scope="col"><p>D</p></th>');
		await editor.destroy();
	});

	it('row 11559 / reference-editor#11886: resizeTableColumn is blocked by the command disabled stack', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 1);

		refresh(editor);
		const command = editor.commands.get('resizeTableColumn')!;
		expect(command.isEnabled).toBe(true);
		command.forceDisabled('row-11559-comments-only');

		editor.execute('resizeTableColumn', { column: 1, width: '120px' });

		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 11812 / reference-editor#12259: same-width single-column resize does not add an empty undo step', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, Undo]);
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('resizeTableColumn', { column: 0, width: '100px' });
		const resized = editor.getData();
		editor.execute('resizeTableColumn', { column: 0, width: '100px' });
		editor.execute('undo');

		expect(resized).toContain('<colgroup><col style="width:100px"></colgroup>');
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 11816 / reference-editor#12266: resizing after column insert undo does not crash', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, Undo]);
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('insertTableColumnRight');
		refresh(editor);
		editor.execute('resizeTableColumn', { column: 1, width: '120px' });
		editor.execute('undo');
		editor.execute('undo');
		selectCell(editor, 0, 1);
		refresh(editor);

		expect(() => editor.execute('resizeTableColumn', { column: 1, width: '90px' })).not.toThrow();
		expect(editor.getData()).toContain('<colgroup><col><col style="width:90px"></colgroup>');
		await editor.destroy();
	});

	it('row 11842 / reference-editor#12300: large tables round-trip without maximum call stack errors', async () => {
		const editor = await TestEditor.create();
		const rows = Array.from({ length: 80 }, (_row, rowIndex) => {
			const cells = Array.from({ length: 40 }, (_cell, columnIndex) => `<td>R${rowIndex}C${columnIndex}</td>`).join('');
			return `<tr>${cells}</tr>`;
		}).join('');

		expect(() => editor.setData(`<table>${rows}</table>`)).not.toThrow();
		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData().match(/<tr>/g)).toHaveLength(80);
		await editor.destroy();
	});

	it('deleteTable commands remove the whole table when only one row/column remains', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('deleteTableColumn');
		expect(editor.getData()).toBe('<p></p>');

		editor.setData('<table><tr><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);
		editor.execute('deleteTableRow');
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('tableProperties null/false values clear attributes and mode', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);

		refresh(editor);
		editor.execute('tableProperties', {
			width: '100%',
			alignment: 'center',
			layout: 'layout',
			plainOutput: true,
		});
		expect(editor.getData()).toContain('class="editor-layout-table editor-table-plain-output"');

		refresh(editor);
		editor.execute('tableProperties', {
			width: null,
			alignment: 'default',
			layout: null,
			plainOutput: false,
		});
		expect(editor.getData()).not.toContain('editor-layout-table editor-table-plain-output');
		expect(editor.getData()).not.toContain('style="width:100%;margin-left:auto;margin-right:auto"');
		expect(editor.getData()).not.toContain('aria-label="Plain output table"');
		await editor.destroy();
	});

	it('registers compact toolbar controls', async () => {
		const editor = await TestEditor.create();
		for (const item of [
			'insertTable',
			'insertTableRowBelow',
			'insertTableColumnLeft',
			'insertTableColumnRight',
			'deleteTable',
			'mergeTableCells',
			'tableProperties',
			'toggleTableCaption',
		]) {
			expect(editor.ui.componentFactory.has(item)).toBe(true);
		}
		const button = editor.ui.componentFactory.create('insertTable');
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Insert table');
		expect(button.element?.querySelector('svg')).not.toBeNull();
		expect(button.element?.querySelector('.ck-button__label')?.getAttribute('aria-hidden')).toBe('true');
		await editor.destroy();
	});

	it('row 15176 / reference-editor#17722: table toggle buttons expose aria-pressed state', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr><tr><td><p>B</p></td></tr></table>');
		selectCell(editor, 1, 0);
		refresh(editor);

		const button = editor.ui.componentFactory.create('toggleTableHeaderRow');
		button.render();

		expect(button.element?.getAttribute('aria-pressed')).toBe('false');
		expect(button.element?.classList.contains('ck-button--on')).toBe(false);

		editor.execute('toggleTableHeaderRow', { header: true });
		refresh(editor);
		await Promise.resolve();

		expect(button.element?.getAttribute('aria-pressed')).toBe('true');
		expect(button.element?.classList.contains('ck-button--on')).toBe(true);
		button.destroy();
		await editor.destroy();
	});

	it('row 13335 / reference-editor#14595: localizes insert column left and right toolbar labels', async () => {
		const editor = await TestEditor.create({ language: createUiLanguageConfig('zh-CN') });
		const left = editor.ui.componentFactory.create('insertTableColumnLeft');
		const right = editor.ui.componentFactory.create('insertTableColumnRight');

		left.render();
		right.render();

		expect(left.element?.getAttribute('aria-label')).toBe('在左侧插入列');
		expect(right.element?.getAttribute('aria-label')).toBe('在右侧插入列');

		left.destroy();
		right.destroy();
		await editor.destroy();
	});

	it('row 11582 / reference-editor#11912: insert table UI accepts arbitrary row and column counts', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		const dialog = editor.ui.componentFactory.create('insertTable');
		dialog.render();
		expect(dialog.element?.getAttribute('aria-label')).toBe('Insert table');
		(dialog as unknown as { open: () => void }).open();
		dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table rows"]')!.value = '4';
		dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table columns"]')!.value = '5';

		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert custom table"]')!.click();

		const data = editor.getData();
		expect(data.match(/<tr>/g)).toHaveLength(4);
		expect(data.match(/<td><p><\/p><\/td>/g)).toHaveLength(20);
		expect(data.startsWith('<p>Before</p><table>')).toBe(true);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 11961 / reference-editor#12471: insert table panel uses CSS grid layout', async () => {
		const editor = await TestEditor.create();
		const dialog = editor.ui.componentFactory.create('insertTable');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		const panel = dialog.element!.querySelector<HTMLElement>('.ck-insert-table-dialog__panel')!;

		expect(panel.style.display).toBe('grid');
		expect(panel.style.gridTemplateColumns).toContain('minmax');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12221 / reference-editor#12818: insert-table panel escapes modal-like clipping and remains interactive', async () => {
		const editor = await TestEditor.create();
		const clippingAncestor = document.createElement('div');
		Object.assign(clippingAncestor.style, { overflow: 'hidden', height: '40px' });
		const dialog = editor.ui.componentFactory.create('insertTable');
		dialog.render();
		clippingAncestor.appendChild(dialog.element!);
		document.body.appendChild(clippingAncestor);

		(dialog as unknown as { open: () => void }).open();
		const panel = dialog.element!.querySelector<HTMLElement>('.ck-insert-table-dialog__panel')!;
		const rows = panel.querySelector<HTMLInputElement>('input[aria-label="Table rows"]')!;
		rows.value = '3';
		rows.dispatchEvent(new Event('input', { bubbles: true }));

		expect(panel.style.position).toBe('fixed');
		expect(panel.style.zIndex).toBe('80');
		expect(panel.hidden).toBe(false);
		expect(rows.value).toBe('3');
		dialog.destroy();
		clippingAncestor.remove();
		await editor.destroy();
	});

	it('row 12233 / reference-editor#12833: insert-table action label remains centered in RTL UI', async () => {
		const editor = await TestEditor.create({ language: { uiLanguage: 'ar' } });
		const dialog = editor.ui.componentFactory.create('insertTable');
		dialog.render();
		dialog.element!.dir = 'rtl';
		(dialog as unknown as { open: () => void }).open();

		const apply = dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert custom table"]')!;
		expect(apply.style.textAlign).toBe('center');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12258 / reference-editor#12873: table caption toolbar button inserts a caption without selection errors', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('toggleTableCaption');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table caption text"]')!.value = 'Summary';

		expect(() =>
			dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply table caption"]')!.click(),
		).not.toThrow();

		expect(editor.getData()).toBe(
			'<table style="caption-side:bottom"><caption>Summary</caption><tr><td><p>A</p></td></tr></table><p></p>',
		);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12509 / reference-editor#13241: inserted table captions default to bottom placement', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		editor.execute('toggleTableCaption', { text: 'Bottom caption' });

		expect(editor.getData()).toBe(
			'<table style="caption-side:bottom"><caption>Bottom caption</caption><tr><td><p>A</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});

	it('row 12523 / reference-editor#13262: opening cell properties does not execute property commands', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="background-color:#ffeeaa"><p>A</p></td><td><p>B</p></td></tr></table>',
		);
		selectCell(editor, 0, 1);
		refresh(editor);
		const command = editor.commands.get('cellProperties')!;
		const executeSpy = vi.spyOn(command, 'execute');
		const before = editor.getData();

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();

		expect(executeSpy).not.toHaveBeenCalled();
		expect(editor.getData()).toBe(before);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12939 / reference-editor#13974: cell properties validation clears after closing and reopening', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		document.body.appendChild(dialog.element!);

		const button = dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Cell properties"]')!;
		button.click();
		const width = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Cell width"]')!;
		width.value = '10 xp';
		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply cell properties"]')!.click();

		const validation = dialog.element!.querySelector<HTMLElement>('.ck-cell-properties-dialog__validation')!;
		expect(validation.hidden).toBe(false);
		expect(validation.textContent).toContain('The value is invalid');

		button.click();
		button.click();

		expect(validation.hidden).toBe(true);
		expect(validation.textContent).toBe('');
		expect(width.value).toBe('');

		dialog.destroy();
		await editor.destroy();
	});

	it('row 12942 / reference-editor#13982: Ctrl+A in a table dialog input selects that input only', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		document.body.appendChild(dialog.element!);
		(dialog as unknown as { open: () => void }).open();

		const panel = dialog.element!.querySelector<HTMLElement>('.ck-cell-properties-dialog__panel')!;
		const width = panel.querySelector<HTMLInputElement>('input[aria-label="Cell width"]')!;
		const bubbleSpy = vi.fn();
		panel.addEventListener('keydown', bubbleSpy);
		width.value = '123px';
		width.focus();
		width.setSelectionRange(1, 3);

		const event = new KeyboardEvent('keydown', {
			key: 'a',
			ctrlKey: true,
			bubbles: true,
			cancelable: true,
		});
		width.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(bubbleSpy).not.toHaveBeenCalled();
		expect(width.selectionStart).toBe(0);
		expect(width.selectionEnd).toBe(width.value.length);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12524 / reference-editor#13266: toggling header row keeps unselected cell styles intact', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr>' +
				'<td style="background-color:#ffeeaa"><p>H1</p></td>' +
				'<td><p>H2</p></td>' +
				'<td><p>H3</p></td>' +
				'</tr><tr>' +
				'<td style="background-color:#ccddff"><p>A1</p></td>' +
				'<td><p>A2</p></td>' +
				'<td><p>A3</p></td>' +
				'</tr></table>',
		);
		selectCell(editor, 1, 1);
		editor.execute('selectTableCells', { fromRow: 1, fromColumn: 1, toRow: 1, toColumn: 2 });
		refresh(editor);

		editor.execute('toggleTableHeaderRow', { header: true });

		expect(editor.getData()).toContain('<th style="background-color:#ffeeaa" scope="col"><p>H1</p></th>');
		expect(editor.getData()).toContain('<td style="background-color:#ccddff"><p>A1</p></td>');
		await editor.destroy();
	});

	it('row 12550 / reference-editor#13303: toggling the header row keeps selection in the originally selected body row', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>H1</p></td><td><p>H2</p></td></tr><tr><td><p>A1</p></td><td><p>A2</p></td></tr><tr><td><p>B1</p></td><td><p>B2</p></td></tr></table>',
		);
		selectCell(editor, 1, 0);
		const selectedParagraph = editor.model.selection.getFirstPosition()?.parent;

		editor.execute('toggleTableHeaderRow', { header: true });

		expect(editor.model.selection.getFirstPosition()?.parent).toBe(selectedParagraph);
		expect(editor.getData()).toContain('<th scope="col"><p>H1</p></th>');
		expect(editor.getData()).toContain('<td><p>A1</p></td>');
		await editor.destroy();
	});

	it('row 12520 / reference-editor#13259: nested table cell selection targets the inner cell', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>Outer</p><table><tr><td><p>Nested</p></td></tr></table></td></tr></table>',
		);
		const outerTable = firstTable(editor)!;
		const outerCell = cellAt(outerTable, 0, 0)!;
		const nestedTable = [...outerCell.getChildren()].find(
			(child): child is model.Element => child instanceof model.Element && child.name === 'table',
		)!;
		const nestedCell = cellAt(nestedTable, 0, 0)!;
		const nestedParagraph = nestedCell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedParagraph, 0)));
		refresh(editor);

		editor.execute('cellProperties', { background: '#ffeeaa' });

		expect(outerCell.getAttribute(TABLE_CELL_BACKGROUND)).toBeUndefined();
		expect(nestedCell.getAttribute(TABLE_CELL_BACKGROUND)).toBe('#ffeeaa');
		expect(editor.getData()).toContain(
			'<table><tr><td><p>Outer</p><table><tr><td style="background-color:#ffeeaa"><p>Nested</p></td></tr></table><p></p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 13627 / reference-editor#15040: tableProperties remains enabled for a selected top-level table', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = firstTable(editor)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));
		refresh(editor);

		expect(editor.commands.get('tableProperties')?.isEnabled).toBe(true);

		editor.execute('tableProperties', { background: '#ffeeaa' });

		expect(table.getAttribute(TABLE_BACKGROUND)).toBe('#ffeeaa');
		expect(editor.getData()).toContain('<table style="background-color:#ffeeaa">');
		await editor.destroy();
	});

	it('row 13628 / reference-editor#15041: tableProperties targets the selected nested table', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>Outer</p><table><tr><td><p>Nested</p></td></tr></table></td></tr></table>',
		);
		const outerTable = firstTable(editor)!;
		const outerCell = cellAt(outerTable, 0, 0)!;
		const nestedTable = [...outerCell.getChildren()].find(
			(child): child is model.Element => child instanceof model.Element && child.name === 'table',
		)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(nestedTable)));
		refresh(editor);

		editor.execute('tableProperties', { background: '#ffeeaa' });

		expect(outerTable.getAttribute(TABLE_BACKGROUND)).toBeUndefined();
		expect(nestedTable.getAttribute(TABLE_BACKGROUND)).toBe('#ffeeaa');
		expect(editor.getData()).toContain(
			'<table><tr><td><p>Outer</p><table style="background-color:#ffeeaa"><tr><td><p>Nested</p></td></tr></table><p></p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 14386 / reference-editor#16251: resizing a nested table column does not widen the outer table', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>Outer</p><table><tr><td><p>Nested A</p></td><td><p>Nested B</p></td></tr></table></td></tr></table>',
		);
		const outerTable = firstTable(editor)!;
		const outerCell = cellAt(outerTable, 0, 0)!;
		const nestedTable = [...outerCell.getChildren()].find(
			(child): child is model.Element => child instanceof model.Element && child.name === 'table',
		)!;
		const nestedCell = cellAt(nestedTable, 0, 0)!;
		const nestedParagraph = nestedCell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedParagraph, 0)));
		refresh(editor);

		editor.execute('resizeTableColumn', { column: 0, width: '90px' });

		expect(outerTable.getAttribute(TABLE_WIDTH)).toBeUndefined();
		expect(outerTable.getAttribute(TABLE_COLUMN_WIDTHS)).toBeUndefined();
		expect(nestedTable.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['90px']);
		expect(editor.getData()).toContain(
			'<table><tr><td><p>Outer</p><table><colgroup><col style="width:90px"></colgroup><tr><td><p>Nested A</p></td><td><p>Nested B</p></td></tr></table><p></p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 14302 / reference-editor#16130: merging cells inside a nested table does not merge the outer table', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><colgroup><col style="width:3.81%"><col style="width:34.91%"><col style="width:61.28%"></colgroup>' +
				'<tr><td><p></p></td><td><p></p></td><td><p></p></td></tr>' +
				'<tr><td><p></p></td><td><table><tr><td><p>A</p></td><td><p>B</p></td><td style="background-color:hsl(0, 75%, 60%)"><p>C</p></td></tr>' +
				'<tr><td><p>D</p></td><td><p>E</p></td><td><p>F</p></td></tr></table></td><td><p></p></td></tr>' +
				'<tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></table>',
		);
		const outerTable = firstTable(editor)!;
		const outerCell = cellAt(outerTable, 1, 1)!;
		const nestedTable = [...outerCell.getChildren()].find(
			(child): child is model.Element => child instanceof model.Element && child.name === 'table',
		)!;
		const nestedMiddle = cellAt(nestedTable, 0, 1)!;
		const nestedRed = cellAt(nestedTable, 0, 2)!;
		const redParagraph = nestedRed.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setAttribute(TABLE_CELL_SELECTED, true, nestedMiddle);
			writer.setAttribute(TABLE_CELL_SELECTED, true, nestedRed);
			writer.setSelection(writer.createPositionAt(redParagraph, 0));
		});
		refresh(editor);

		editor.execute('mergeTableCells');

		expect(outerTable.getAttribute(TABLE_CELL_COLSPAN)).toBeUndefined();
		expect(outerCell.getAttribute(TABLE_CELL_COLSPAN)).toBeUndefined();
		expect(nestedMiddle.parent).toBeTruthy();
		expect(nestedMiddle.getAttribute(TABLE_CELL_COLSPAN)).toBe(2);
		expect(nestedMiddle.getAttribute(TABLE_CELL_BACKGROUND)).toBe('hsl(0,75%,60%)');
		expect((nestedRed.root as { rootName?: string }).rootName).toBe('$graveyard');
		expect(editor.getData()).toContain(
			'<table><tr><td><p>A</p></td><td colspan="2" style="background-color:hsl(0,75%,60%)"><p>B</p><p>C</p></td></tr>',
		);
		await editor.destroy();
	});

	it('row 11874 / reference-editor#12344: Space on insert-table apply control executes insertTable', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		const dialog = editor.ui.componentFactory.create('insertTable');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table rows"]')!.value = '2';
		dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table columns"]')!.value = '3';
		const apply = dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert custom table"]')!;
		apply.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));

		const data = editor.getData();
		expect(data.match(/<tr>/g)).toHaveLength(2);
		expect(data.match(/<td><p><\/p><\/td>/g)).toHaveLength(6);
		expect(data.startsWith('<p>Before</p><table>')).toBe(true);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 11871 / reference-editor#12339: Alt+F10 while an insert-table dropdown is open does not throw', async () => {
		const editor = await TestEditor.create();
		const dialog = editor.ui.componentFactory.create('insertTable');
		dialog.render();
		document.body.appendChild(dialog.element!);
		(dialog as unknown as { open: () => void }).open();

		const event = new KeyboardEvent('keydown', {
			key: 'F10',
			altKey: true,
			bubbles: true,
			cancelable: true,
		});

		expect(() => editor.keystrokes.press(event)).not.toThrow();
		dialog.destroy();
		await editor.destroy();
	});

	it('row 10862 / reference-editor#10935: table property width validation explains accepted units and whitespace', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);
		const dialog = editor.ui.componentFactory.create('tableProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		const width = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table width"]')!;
		width.value = '10 px';

		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply table properties"]')!.click();

		const alert = dialog.element!.querySelector<HTMLElement>('[role="alert"]')!;
		expect(alert.hidden).toBe(false);
		expect(alert.textContent).toContain('Avoid whitespace');
		expect(alert.textContent).toContain('50%');
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table>');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 11755 / reference-editor#12181: table properties reject zero width so the table remains selectable', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);
		const dialog = editor.ui.componentFactory.create('tableProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		const width = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table width"]')!;
		width.value = '0';

		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply table properties"]')!.click();

		const alert = dialog.element!.querySelector<HTMLElement>('[role="alert"]')!;
		expect(alert.hidden).toBe(false);
		expect(alert.textContent).toContain('greater than zero');
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table>');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 7603 / reference-editor#6183: clearing table properties removes the previous width', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);
		editor.execute('tableProperties', { width: '80%' });
		expect(editor.getData()).toContain('style="width:80%"');
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('tableProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		const width = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Table width"]')!;
		expect(width.value).toBe('80%');
		width.value = '';
		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply table properties"]')!.click();

		expect(editor.getData()).not.toContain('width:80%');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 11566 / reference-editor#11895: table properties controls all expose accessible names', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);
		const dialog = editor.ui.componentFactory.create('tableProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();

		const controls = [
			...dialog.element!.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>(
				'input, select, button',
			),
		];
		expect(controls.map(control => control.getAttribute('aria-label') ?? control.textContent?.trim())).toEqual([
			'Table properties',
			'Table width',
			'Table border',
			'Table alignment',
			'Caption side',
			'Apply table properties',
		]);
		expect(dialog.element!.querySelector('input[type="color"]')).toBeNull();
		dialog.destroy();
		await editor.destroy();
	});

	it('row 11615 / reference-editor#11960: table and cell property panels expose dialog semantics', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		for (const [component, label] of [
			['tableProperties', 'Table properties'],
			['cellProperties', 'Cell properties'],
		] as const) {
			const dialog = editor.ui.componentFactory.create(component);
			dialog.render();
			const button = dialog.element!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
			const panel = dialog.element!.querySelector<HTMLElement>(`.ck-${component === 'tableProperties' ? 'table' : 'cell'}-properties-dialog__panel`)!;

			expect(button.getAttribute('aria-haspopup')).toBe('dialog');
			expect(button.getAttribute('aria-expanded')).toBe('false');
			expect(button.getAttribute('aria-controls')).toBe(panel.id);
			expect(panel.id).toBeTruthy();
			expect(panel.getAttribute('role')).toBe('dialog');
			expect(panel.getAttribute('aria-label')).toBe(label);
			expect(panel.getAttribute('aria-modal')).toBe('false');

			(dialog as unknown as { open: () => void; close: () => void }).open();
			expect(button.getAttribute('aria-expanded')).toBe('true');
			(dialog as unknown as { open: () => void; close: () => void }).close();
			expect(button.getAttribute('aria-expanded')).toBe('false');
			dialog.destroy();
		}

		await editor.destroy();
	});

	it('row 14305 / reference-editor#16133: table properties panel stays inside the viewport vertically', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);
		const dialog = editor.ui.componentFactory.create('tableProperties');
		dialog.render();
		const toolbar = document.createElement('div');
		toolbar.className = 'ck-toolbar';
		toolbar.append(dialog.element!);
		document.body.append(toolbar);
		const button = dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Table properties"]')!;
		const panel = dialog.element!.querySelector<HTMLElement>('.ck-table-properties-dialog__panel')!;
		const previousClientHeight = Object.getOwnPropertyDescriptor(document.documentElement, 'clientHeight');
		const previousInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
		Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 120 });
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 120 });
		button.getBoundingClientRect = () =>
			({ top: 70, bottom: 90, left: 12, right: 44, width: 32, height: 20, x: 12, y: 70, toJSON: () => ({}) }) as DOMRect;
		toolbar.getBoundingClientRect = () =>
			({ top: 0, bottom: 96, left: 0, right: 320, width: 320, height: 96, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
		panel.getBoundingClientRect = () =>
			({ top: 0, bottom: 180, left: 0, right: 240, width: 240, height: 96, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

		(dialog as unknown as { open: () => void }).open();

		expect(Number.parseInt(panel.style.top, 10) + 96).toBeLessThanOrEqual(112);
		expect(Number.parseInt(panel.style.left, 10)).toBeGreaterThanOrEqual(8);

		if (previousClientHeight) Object.defineProperty(document.documentElement, 'clientHeight', previousClientHeight);
		else delete (document.documentElement as unknown as { clientHeight?: number }).clientHeight;
		if (previousInnerHeight) Object.defineProperty(window, 'innerHeight', previousInnerHeight);
		else delete (window as unknown as { innerHeight?: number }).innerHeight;
		toolbar.remove();
		dialog.destroy();
		await editor.destroy();
	});

	it('row 10649 / reference-editor#10635 keeps table selection commands enabled in read-only mode', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		selectCell(editor, 0, 0);

		editor.isReadOnly = true;
		refresh(editor);

		expect(editor.commands.get('selectTableRow')?.isEnabled).toBe(true);
		expect(editor.commands.get('selectTableColumn')?.isEnabled).toBe(true);
		editor.execute('selectTableRow');
		expect(selectedCellCount(editor)).toBe(2);
		editor.execute('selectTableColumn', { column: 1 });
		expect(selectedCellCount(editor)).toBe(2);

		await editor.destroy();
	});

	it('row 10894 / reference-editor#10969: moving selection outside a table clears selected cell markers', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table><p>Outside</p>');
		selectCell(editor, 0, 0);
		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		expect(selectedCellCount(editor)).toBe(2);
		const outside = editor.model.getRoot('main')!.getChild(1) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(outside, 0)));

		expect(selectedCellCount(editor)).toBe(0);
		await editor.destroy();
	});

	it('row 8094 / reference-editor#6679: table property form buttons follow command disabled state', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);
		const dialog = editor.ui.componentFactory.create('tableProperties');
		dialog.render();
		const button = dialog.element?.querySelector('button[aria-label="Table properties"]') as HTMLButtonElement;
		expect(button.disabled).toBe(false);

		editor.commands.get('tableProperties')!.forceDisabled('row-8094');
		refresh(editor);

		expect(button.disabled).toBe(true);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12172 / reference-editor#12747: applying one cell property does not reset mixed selected-cell values', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr>' +
				'<td style="background-color:#ffeeaa;border:1px solid red"><p>A</p></td>' +
				'<td style="background-color:#ccddff;border:2px dashed blue"><p>B</p></td>' +
				'</tr></table>',
		);
		selectCell(editor, 0, 0);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		const width = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Cell width"]')!;
		width.value = '88px';

		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply cell properties"]')!.click();

		const table = firstTable(editor)!;
		const first = cellAt(table, 0, 0)!;
		const second = cellAt(table, 0, 1)!;
		expect(first.getAttribute(TABLE_CELL_WIDTH)).toBe('88px');
		expect(second.getAttribute(TABLE_CELL_WIDTH)).toBe('88px');
		expect(first.getAttribute(TABLE_CELL_BACKGROUND)).toBe('#ffeeaa');
		expect(second.getAttribute(TABLE_CELL_BACKGROUND)).toBe('#ccddff');
		expect(first.getAttribute(TABLE_CELL_BORDER)).toBe('1px solid red');
		expect(second.getAttribute(TABLE_CELL_BORDER)).toBe('2px dashed blue');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 14629 / reference-editor#16664: applying a cell background from the styling dialog has a non-null value source', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		const background = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Cell background"]')!;
		background.value = '#ffeeaa';

		expect(() =>
			dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply cell properties"]')!.click(),
		).not.toThrow();
		expect(editor.getData()).toContain('<td style="background-color:#ffeeaa"><p>A</p></td>');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12433 / reference-editor#13126: clicking Cell properties only opens the dialog and preserves table style', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table style="width:489.05pt;border:1px solid #999">' +
				'<tr><td><p>구분</p></td><td><p>식별자</p></td><td><p>예제</p></td></tr>' +
				'<tr><td><p></p></td><td><p></p></td><td><p></p></td></tr>' +
				'</table>',
		);
		selectCell(editor, 0, 0);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 2 });
		refresh(editor);
		const before = editor.getData();

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Cell properties"]')!.click();

		expect((dialog as unknown as { isOpen: () => boolean }).isOpen()).toBe(true);
		expect(editor.getData()).toBe(before);
		expect(editor.getData()).toContain('style="width:489.05pt;border:1px solid #999"');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 12435 / reference-editor#13129: table content styles do not clip collaboration user markers', async () => {
		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles')?.textContent ?? '';

		expect(style).toContain('.editor-table-cell');
		expect(style).not.toMatch(/overflow\s*:\s*(hidden|clip)/i);
		expect(style).not.toMatch(/overflow-[xy]\s*:\s*(hidden|clip)/i);
		await editor.destroy();
	});

	it('row 12320 / reference-editor#12980: cell properties dialog follows RTL UI direction', async () => {
		const editor = await TestEditor.create({
			language: {
				uiLanguage: 'ar',
				contentLanguage: 'en',
				uiLanguageDirection: 'rtl',
				contentLanguageDirection: 'ltr',
			},
		});
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		(dialog as unknown as { open: () => void }).open();
		const host = dialog.element!;
		const panel = host.querySelector<HTMLElement>('[role="dialog"]')!;

		expect(host.getAttribute('dir')).toBe('rtl');
		expect(host.dataset.editorCloneUiDirection).toBe('rtl');
		expect(panel.getAttribute('dir')).toBe('rtl');
		expect(panel.style.direction).toBe('rtl');

		dialog.destroy();
		await editor.destroy();
	});

	it('row 12554 / reference-editor#13307: an open cell properties panel is repositioned on viewport scroll', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		selectCell(editor, 0, 0);
		refresh(editor);

		const dialog = editor.ui.componentFactory.create('cellProperties');
		dialog.render();
		const toolbar = document.createElement('div');
		toolbar.className = 'ck-toolbar';
		document.body.append(toolbar);
		toolbar.append(dialog.element!);

		const button = dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Cell properties"]')!;
		const panel = dialog.element!.querySelector<HTMLElement>('[role="dialog"]')!;
		let triggerTop = 96;
		vi.spyOn(button, 'getBoundingClientRect').mockImplementation(
			() =>
				({
					top: triggerTop,
					bottom: triggerTop + 32,
					left: 44,
					right: 76,
					width: 32,
					height: 32,
					x: 44,
					y: triggerTop,
					toJSON: () => ({}),
				}) as DOMRect,
		);
		vi.spyOn(toolbar, 'getBoundingClientRect').mockImplementation(
			() =>
				({
					top: triggerTop - 8,
					bottom: triggerTop + 34,
					left: 0,
					right: 400,
					width: 400,
					height: 42,
					x: 0,
					y: triggerTop - 8,
					toJSON: () => ({}),
				}) as DOMRect,
		);
		vi.spyOn(panel, 'getBoundingClientRect').mockImplementation(
			() =>
				({
					top: 0,
					bottom: 80,
					left: 0,
					right: 180,
					width: 180,
					height: 80,
					x: 0,
					y: 0,
					toJSON: () => ({}),
				}) as DOMRect,
		);

		button.click();
		expect(panel.style.top).toBe('134px');

		triggerTop = 240;
		window.dispatchEvent(new Event('scroll'));

		expect(panel.style.top).toBe('278px');
		dialog.destroy();
		toolbar.remove();
		await editor.destroy();
	});

	it('row 12305 / reference-editor#12952: tfoot survives source-editing style data round-trips', async () => {
		const editor = await TestEditor.create();
		const html =
			'<table>' +
			'<thead><tr><th scope="col"><p>Items</p></th><th scope="col"><p>Expenditure</p></th></tr></thead>' +
			'<tbody><tr><th scope="row"><p>Donuts</p></th><td><p>3,000</p></td></tr></tbody>' +
			'<tfoot><tr><th scope="row"><p>Totals</p></th><td><p>21,000</p></td></tr></tfoot>' +
			'</table>';

		editor.setData(html);
		const first = editor.getData();
		editor.setData(first);

		expect(editor.getData()).toContain('<tfoot>');
		expect(editor.getData()).toContain('<th scope="row"><p>Totals</p></th>');
		await editor.destroy();
	});

	it('row 12387 / reference-editor#13053: setData(getData()) keeps data marker positions stable inside table cells', async () => {
		const editor = await TestEditor.create();
		editor.conversion.for('upcast').markerToData({ model: 'comment', view: 'span' });
		editor.conversion.for('dataDowncast').markerToData({ model: 'comment', view: 'span' });
		editor.setData('<table><tr><td><p>Cell text</p></td></tr></table>');
		const table = firstTable(editor)!;
		const paragraph = cellAt(table, 0, 0)!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.addMarker('comment:cell', {
				range: writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, 5)),
				usingOperation: true,
				affectsData: true,
			});
		});

		const first = editor.getData();
		editor.setData(first);
		const second = editor.getData();
		editor.setData(second);
		const marker = editor.model.markers.get('comment:cell')!;

		expect(second).toBe(first);
		expect(editor.getData()).toBe(first);
		expect((marker.getStart().parent as model.Element).name).toBe('paragraph');
		expect(((marker.getStart().parent as model.Element).parent as model.Element).name).toBe(TABLE_CELL);
		expect(marker.getStart().offset).toBe(1);
		expect(marker.getEnd().offset).toBe(5);
		await editor.destroy();
	});
});

function firstTable(editor: TestEditor): model.Element | null {
	return [...editor.model.getRoot('main')!.getChildren()].find(
		(child): child is model.Element => child instanceof model.Element && child.name === 'table',
	) ?? null;
}

function cellAt(table: model.Element, rowIndex: number, cellIndex: number): model.Element | null {
	const row = table.getChild(rowIndex);
	if (!(row instanceof model.Element)) return null;
	const cell = row.getChild(cellIndex);
	return cell instanceof model.Element && cell.name === TABLE_CELL ? cell : null;
}

function selectCell(editor: TestEditor, rowIndex: number, cellIndex: number): void {
	editor.model.change(writer => {
		const table = [...editor.model.getRoot('main')!.getChildren()].find(
			(child): child is model.Element => child instanceof model.Element && child.name === 'table',
		);
		expect(table).toBeDefined();
		const row = table!.getChild(rowIndex) as model.Element;
		const cell = row.getChild(cellIndex) as model.Element;
		expect(cell.name).toBe(TABLE_CELL);
		const paragraph = cell.getChild(0) as model.Element;
		writer.setSelection(writer.createPositionAt(paragraph, 0));
	});
}

function refresh(editor: TestEditor): void {
	for (const [, command] of editor.commands) command.refresh();
}

function selectedCellCount(editor: TestEditor): number {
	let count = 0;
	for (const child of editor.model.getRoot('main')!.getChildren()) {
		if (!(child instanceof model.Element) || child.name !== 'table') continue;
		for (const row of child.getChildren()) {
			if (!(row instanceof model.Element)) continue;
			for (const cell of row.getChildren()) {
				if (cell instanceof model.Element && cell.getAttribute(TABLE_CELL_SELECTED) === true) count++;
			}
		}
	}
	return count;
}

function textChildren(element: model.Element): model.Text[] {
	return [...element.getChildren()].filter((child): child is model.Text => child instanceof model.Text);
}
