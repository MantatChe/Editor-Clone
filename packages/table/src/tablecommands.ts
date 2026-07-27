// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	TABLE,
	TABLE_ALIGNMENT,
	TABLE_BACKGROUND,
	TABLE_BORDER,
	TABLE_CAPTION,
	TABLE_CAPTION_SIDE,
	TABLE_CELL,
	TABLE_CELL_ALIGNMENT,
	TABLE_CELL_BACKGROUND,
	TABLE_CELL_BORDER,
	TABLE_CELL_COLSPAN,
	TABLE_CELL_HEADER,
	TABLE_CELL_MERGE_HISTORY,
	TABLE_CELL_ROWSPAN,
	TABLE_CELL_SELECTED,
	TABLE_CELL_VERTICAL_ALIGNMENT,
	TABLE_CELL_WIDTH,
	TABLE_COLUMN_ATTRIBUTES,
	TABLE_COLGROUP_ATTRIBUTES,
	TABLE_COLUMN_WIDTHS,
	TABLE_HEIGHT,
	TABLE_LAYOUT,
	TABLE_PLAIN_OUTPUT,
	TABLE_ROW,
	TABLE_SECTION_ATTRIBUTES,
	TABLE_SECTION_NAME,
	TABLE_WIDTH,
} from './constants.js';
import {
	isTableColumnResizeAllowed,
	readDefaultTableAttributes,
	restrictTableResizeWidth,
} from './tableconfig.js';
import {
	normalizeBorder,
	normalizeColor,
	normalizeColumnWidths,
	normalizeCssLength,
	normalizePositiveCssLength,
} from './styleutils.js';
import {
	buildTableMap,
	clearSelectedCells,
	createParagraph,
	createTableCell,
	createStaticTable,
	createTableRow,
	ensureParagraphAfterTable,
	findInsertCellIndex,
	getCaption,
	getCells,
	getRows,
	getSelectedTableContext,
	getTableFromSelectionOrFirst,
	locateCell,
	selectFirstEditablePosition,
	selectedCells,
	selectedCellsOrCurrent,
	setOrRemoveAttribute,
	spanValue,
	tableColumnCount,
	type TableSlot,
} from './tableutils.js';

export interface InsertTableOptions {
	readonly rows?: number;
	readonly columns?: number;
}

export class InsertTableCommand extends Command {
	override execute(options: InsertTableOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const rows = clampPositiveInt(options.rows ?? 2, 1, 30);
		const columns = clampPositiveInt(options.columns ?? 2, 1, 20);

		editor.model.change(writer => {
			const position = findInsertionPosition(editor.model, writer);
			if (!position || !editor.model.schema.checkChild(position.parent, TABLE)) return;
			const table = insertTableAtPosition(
				writer,
				position,
				rows,
				columns,
				readDefaultTableAttributes(editor.config.get('table.tableProperties.defaultProperties')),
			);
			ensureParagraphAfterTable(writer, editor.model.schema, table);
			const firstRow = getRows(table)[0];
			const firstCell = firstRow ? getCells(firstRow)[0] : null;
			if (firstCell) selectFirstEditablePosition(writer, firstCell);
		});
		editor.editing?.forceRender();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (isObjectSelected(editor.model)) return false;
		const position = editor.model.selection.getFirstPosition();
		const parent = tableInsertionParent(position, editor.model.getRoot('main'), editor.model.schema);
		return Boolean(parent && editor.model.schema.checkChild(parent, TABLE));
	}
}

/** Removes the table containing the current selection and emits a data change. */
export class DeleteTableCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		const context = getSelectedTableContext(editor.model.selection);
		if (!context) return;
		editor.model.change(writer => removeTableAndSelectAfter(writer, editor.model.schema, context.table));
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getSelectedTableContext(this.editor.model.selection));
	}
}

function isObjectSelected(document: model.Document): boolean {
	const selected = document.selection.getSelectedElement();
	return selected instanceof model.Element && document.schema.isObject(selected);
}

function insertTableAtPosition(
	writer: model.Writer,
	position: model.Position,
	rows: number,
	columns: number,
	attributes: Record<string, unknown> = {},
): model.Element {
	const table = createStaticTable(rows, columns);
	writer.insert(table, position);
	for (const [key, value] of Object.entries(attributes)) {
		writer.setAttribute(key, value, table);
	}
	return table;
}

export type RowColumnOperation =
	| 'insertRowAbove'
	| 'insertRowBelow'
	| 'insertColumnLeft'
	| 'insertColumnRight'
	| 'deleteRow'
	| 'deleteColumn';

export class TableRowColumnCommand extends Command {
	constructor(private readonly operation: RowColumnOperation) {
		super();
	}

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		const pendingSelectionAttributes = new Map(editor.model.selection.getAttributes());
		editor.model.change(writer => {
			const context = getSelectedTableContext(editor.model.selection);
			if (!context) return;
			switch (this.operation) {
				case 'insertRowAbove':
					insertRow(writer, context.table, context.rowIndex, context.columnIndex, pendingSelectionAttributes);
					break;
				case 'insertRowBelow':
					insertRow(writer, context.table, context.rowIndex + 1, context.columnIndex, pendingSelectionAttributes);
					break;
				case 'insertColumnLeft':
					insertColumn(writer, context.table, context.columnIndex);
					selectCellAt(writer, context.table, context.rowIndex, context.columnIndex);
					break;
				case 'insertColumnRight':
					insertColumn(writer, context.table, context.columnIndex + 1);
					selectCellAt(writer, context.table, context.rowIndex, context.columnIndex + 1);
					break;
				case 'deleteRow':
					deleteRow(writer, editor.model.schema, context.table, context.rowIndex, context.columnIndex);
					break;
				case 'deleteColumn':
					deleteColumn(writer, editor.model.schema, context.table, context.columnIndex, context.rowIndex);
					break;
			}
			ensureParagraphAfterTable(writer, editor.model.schema, context.table);
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getSelectedTableContext(this.editor.model.selection));
	}
}

export interface SelectTableCellsOptions {
	readonly fromRow?: number;
	readonly fromColumn?: number;
	readonly toRow?: number;
	readonly toColumn?: number;
	readonly clear?: boolean;
}

export class SelectTableCellsCommand extends Command {
	override get affectsData(): boolean {
		return false;
	}

	override execute(options: SelectTableCellsOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const table = getTableFromSelectionOrFirst(editor.model);
			if (!table) return;
			clearSelectedCells(writer, table);
			if (options.clear) return;
			const context = getSelectedTableContext(editor.model.selection);
			const fromRow = clampNonNegativeInt(options.fromRow ?? context?.rowIndex ?? 0);
			const fromColumn = clampNonNegativeInt(options.fromColumn ?? context?.columnIndex ?? 0);
			const toRow = clampNonNegativeInt(options.toRow ?? fromRow);
			const toColumn = clampNonNegativeInt(options.toColumn ?? fromColumn);
			const minRow = Math.min(fromRow, toRow);
			const maxRow = Math.max(fromRow, toRow);
			const minColumn = Math.min(fromColumn, toColumn);
			const maxColumn = Math.max(fromColumn, toColumn);
			const map = buildTableMap(table);
			const safeMaxRow = Math.max(0, Math.min(maxRow, map.length - 1));
			const safeMinRow = Math.max(0, Math.min(minRow, safeMaxRow));
			const selected = new Set<model.Element>();
			for (const row of map.slice(safeMinRow, safeMaxRow + 1)) {
				const rowSafeMaxColumn = Math.max(0, Math.min(maxColumn, row.length - 1));
				const rowSafeMinColumn = Math.max(0, Math.min(minColumn, rowSafeMaxColumn));
				for (let column = rowSafeMinColumn; column <= rowSafeMaxColumn; column++) {
					const slot = row[column];
					if (slot?.isAnchor) selected.add(slot.cell);
				}
			}
			for (const cell of selected) writer.setAttribute(TABLE_CELL_SELECTED, true, cell);
			const first = selected.values().next().value as model.Element | undefined;
			if (first) selectFirstEditablePosition(writer, first);
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getTableFromSelectionOrFirst(this.editor.model));
	}
}

export class MergeTableCellsCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const table = getTableFromSelectionOrFirst(editor.model);
			if (!table) return;
			const cells = selectedCells(table);
			if (cells.length < 2) return;
			const rect = selectedRectangle(table, cells);
			if (!rect || !isRectangularSelection(table, cells, rect)) return;
			if (!isHeaderMergeAllowed(cells)) return;
			const map = buildTableMap(table);
			const anchor = map[rect.minRow]?.[rect.minColumn];
			if (!anchor?.cell) return;
			const target = anchor.cell;
			const activeCell = getSelectedTableContext(editor.model.selection)?.cell;
			const attributeSource = activeCell && cells.includes(activeCell) ? activeCell : target;
			const preservedAttributes = collectMergePreservedAttributes(attributeSource);
			const mergedWidth = mergedCellWidth(table, cells, rect);
			if (mergedWidth) preservedAttributes.set(TABLE_CELL_WIDTH, mergedWidth);
			const sortedCells = [...cells].sort((a, b) => {
				const aSlot = locateCell(table, a);
				const bSlot = locateCell(table, b);
				const rowCompare =
					(aSlot?.rowIndex ?? Number.MAX_SAFE_INTEGER) - (bSlot?.rowIndex ?? Number.MAX_SAFE_INTEGER);
				if (rowCompare !== 0) return rowCompare;
				return (
					(aSlot?.columnIndex ?? Number.MAX_SAFE_INTEGER) - (bSlot?.columnIndex ?? Number.MAX_SAFE_INTEGER)
				);
			});
			const mergeHistory = sortedCells.map(cell =>
				serializeSplitCellAttributes(collectSplitCellAttributes(cell)),
			);
			for (const cell of sortedCells) {
				if (cell === target || !cell.parent) continue;
				for (const child of [...cell.getChildren()]) {
					if (child instanceof model.Text) {
						writer.insertText(child.data, {}, target, 'end');
					} else if (child instanceof model.Element) {
						writer.insert(writer.cloneElement(child, true), target, 'end');
					} else {
						writer.insertText('', {}, target, 'end');
					}
				}
				writer.remove(cell);
			}
			setOrRemoveAttribute(writer, TABLE_CELL_COLSPAN, rect.maxColumn - rect.minColumn + 1, target);
			setOrRemoveAttribute(writer, TABLE_CELL_ROWSPAN, rect.maxRow - rect.minRow + 1, target);
			applyMergePreservedAttributes(writer, target, preservedAttributes);
			writer.setAttribute(TABLE_CELL_MERGE_HISTORY, mergeHistory, target);
			clearSelectedCells(writer, table);
			ensureParagraphAfterTable(writer, editor.model.schema, table);
			selectFirstEditablePosition(writer, target);
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const table = getTableFromSelectionOrFirst(editor.model);
		if (!table) return false;
		const cells = selectedCells(table);
		const rect = selectedRectangle(table, cells);
		return Boolean(
			cells.length > 1 && rect && isRectangularSelection(table, cells, rect) && isHeaderMergeAllowed(cells),
		);
	}
}

export class SplitTableCellCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const context = getSelectedTableContext(editor.model.selection);
			if (!context) return;
			const colspan = spanValue(context.cell.getAttribute(TABLE_CELL_COLSPAN));
			const rowspan = spanValue(context.cell.getAttribute(TABLE_CELL_ROWSPAN));
			if (colspan === 1 && rowspan === 1) return;
			const mergeHistory = readMergeHistory(context.cell);
			const splitCellAttributes = collectSplitCellAttributes(context.cell);
			writer.removeAttribute(TABLE_CELL_COLSPAN, context.cell);
			writer.removeAttribute(TABLE_CELL_ROWSPAN, context.cell);
			writer.removeAttribute(TABLE_CELL_MERGE_HISTORY, context.cell);
			const anchorAttributes = mergeHistory?.[0] ?? splitCellAttributes;
			syncSplitCellAttributes(writer, context.cell, anchorAttributes);
			const rows = getRows(context.table);
			const anchorIndex = getCells(context.row).indexOf(context.cell);
			let historyIndex = 1;
			for (let r = context.rowIndex; r < context.rowIndex + rowspan; r++) {
				const row = rows[r];
				if (!row) continue;
				const insertIndex =
					r === context.rowIndex ? anchorIndex + 1 : findInsertCellIndex(row, context.columnIndex);
				const count = r === context.rowIndex ? colspan - 1 : colspan;
				for (let i = 0; i < count; i++) {
					const cell = createTableCell(writer);
					writer.insert(cell, row, insertIndex + i);
					applySplitCellAttributes(writer, cell, mergeHistory?.[historyIndex++] ?? splitCellAttributes);
				}
			}
			ensureParagraphAfterTable(writer, editor.model.schema, context.table);
			selectFirstEditablePosition(writer, context.cell);
		});
	}

	protected _checkEnabled(): boolean {
		const context = this.editor ? getSelectedTableContext(this.editor.model.selection) : null;
		return Boolean(
			context &&
			(spanValue(context.cell.getAttribute(TABLE_CELL_COLSPAN)) > 1 ||
				spanValue(context.cell.getAttribute(TABLE_CELL_ROWSPAN)) > 1),
		);
	}
}

export interface TablePropertiesOptions {
	readonly width?: string | null;
	readonly height?: string | null;
	readonly alignment?: 'left' | 'center' | 'right' | 'default' | null;
	readonly layout?: 'content' | 'layout' | boolean | null;
	readonly plainOutput?: boolean | null;
	readonly border?: string | null;
	readonly background?: string | null;
	readonly columnWidths?: readonly (string | null)[] | null;
	readonly captionSide?: 'top' | 'bottom' | 'default' | null;
}

export class TablePropertiesCommand extends Command {
	override execute(options: TablePropertiesOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const table = getTableFromSelectionOrFirst(editor.model);
			if (!table) return;
			if ('width' in options) {
				const width = restrictTableResizeWidth(
					normalizePositiveCssLength(options.width),
					editor.config.get('table.resizeRestrictions'),
				);
				setOrRemoveAttribute(writer, TABLE_WIDTH, width, table);
			}
			if ('height' in options)
				setOrRemoveAttribute(writer, TABLE_HEIGHT, normalizeCssLength(options.height), table);
			if ('alignment' in options)
				setOrRemoveAttribute(writer, TABLE_ALIGNMENT, normalizeAlignment(options.alignment), table);
			const layout = 'layout' in options ? normalizeLayout(options.layout) : null;
			if ('layout' in options) setOrRemoveAttribute(writer, TABLE_LAYOUT, layout, table);
			if ('plainOutput' in options)
				setOrRemoveAttribute(writer, TABLE_PLAIN_OUTPUT, options.plainOutput === true ? true : null, table);
			if (layout === 'layout') clearHeaderCells(writer, table);
			if ('border' in options) setOrRemoveAttribute(writer, TABLE_BORDER, normalizePropertyDialogBorder(options.border), table);
			if ('background' in options)
				setOrRemoveAttribute(writer, TABLE_BACKGROUND, normalizeColor(options.background), table);
			if ('columnWidths' in options)
				setOrRemoveAttribute(writer, TABLE_COLUMN_WIDTHS, normalizeColumnWidths(options.columnWidths), table);
			if (
				(('columnWidths' in options && normalizeColumnWidths(options.columnWidths) === null) ||
					(!('columnWidths' in options) &&
						'width' in options &&
						restrictTableResizeWidth(
							normalizePositiveCssLength(options.width),
							editor.config.get('table.resizeRestrictions'),
						) === null))
			) {
				setOrRemoveAttribute(writer, TABLE_COLUMN_WIDTHS, null, table);
				setOrRemoveAttribute(writer, TABLE_COLGROUP_ATTRIBUTES, null, table);
				setOrRemoveAttribute(writer, TABLE_COLUMN_ATTRIBUTES, null, table);
			}
			if ('captionSide' in options)
				setOrRemoveAttribute(writer, TABLE_CAPTION_SIDE, normalizeCaptionSide(options.captionSide), table);
			ensureParagraphAfterTable(writer, editor.model.schema, table);
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getTableFromSelectionOrFirst(this.editor.model));
	}

	protected _getValue(): unknown {
		const table = this.editor ? getTableFromSelectionOrFirst(this.editor.model) : null;
		return table
			? {
					width: table.getAttribute(TABLE_WIDTH) ?? null,
					height: table.getAttribute(TABLE_HEIGHT) ?? null,
					alignment: table.getAttribute(TABLE_ALIGNMENT) ?? 'default',
					layout: table.getAttribute(TABLE_LAYOUT) ?? 'content',
					plainOutput: table.getAttribute(TABLE_PLAIN_OUTPUT) === true,
					border: table.getAttribute(TABLE_BORDER) ?? null,
					background: table.getAttribute(TABLE_BACKGROUND) ?? null,
					columnWidths: table.getAttribute(TABLE_COLUMN_WIDTHS) ?? null,
					captionSide: table.getAttribute(TABLE_CAPTION_SIDE) ?? 'top',
				}
			: null;
	}
}

export interface CellPropertiesOptions {
	readonly width?: string | null;
	readonly background?: string | null;
	readonly border?: string | null;
	readonly alignment?: 'left' | 'center' | 'right' | 'justify' | 'default' | null;
	readonly verticalAlignment?: 'top' | 'middle' | 'bottom' | 'default' | null;
	readonly header?: boolean | null;
}

export class CellPropertiesCommand extends Command {
	override execute(options: CellPropertiesOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const cells = selectedCellsOrCurrent(editor.model);
			const widthCells = 'width' in options ? cellsInSameColumns(cells) : [];
			const touchedTables = new Set<model.Element>();
			if ('width' in options) {
				for (const cell of widthCells) {
					setOrRemoveAttribute(writer, TABLE_CELL_WIDTH, normalizeCssLength(options.width), cell);
					addCellTable(touchedTables, cell);
				}
			}
			for (const cell of cells) {
				if ('background' in options)
					setOrRemoveAttribute(writer, TABLE_CELL_BACKGROUND, normalizeColor(options.background), cell);
				if ('border' in options)
					setOrRemoveAttribute(writer, TABLE_CELL_BORDER, normalizePropertyDialogBorder(options.border), cell);
				if ('alignment' in options)
					setOrRemoveAttribute(writer, TABLE_CELL_ALIGNMENT, normalizeCellAlignment(options.alignment), cell);
				if ('verticalAlignment' in options)
					setOrRemoveAttribute(
						writer,
						TABLE_CELL_VERTICAL_ALIGNMENT,
						normalizeCellVerticalAlignment(options.verticalAlignment),
						cell,
					);
				if ('header' in options)
					setOrRemoveAttribute(writer, TABLE_CELL_HEADER, options.header === true ? true : null, cell);
				addCellTable(touchedTables, cell);
			}
			for (const table of touchedTables) ensureParagraphAfterTable(writer, editor.model.schema, table);
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && selectedCellsOrCurrent(this.editor.model).length > 0);
	}

	protected _getValue(): unknown {
		const cells = this.editor ? selectedCellsOrCurrent(this.editor.model) : [];
		return cells.length > 0
			? {
					width: commonCellAttribute(cells, TABLE_CELL_WIDTH) ?? null,
					background: commonCellAttribute(cells, TABLE_CELL_BACKGROUND) ?? null,
					border: commonCellAttribute(cells, TABLE_CELL_BORDER) ?? null,
					alignment: commonCellAttribute(cells, TABLE_CELL_ALIGNMENT) ?? 'default',
					verticalAlignment: commonCellAttribute(cells, TABLE_CELL_VERTICAL_ALIGNMENT) ?? 'default',
					header: commonCellBooleanAttribute(cells, TABLE_CELL_HEADER),
				}
			: null;
	}
}

function normalizePropertyDialogBorder(value: unknown): string | null {
	const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
	const widthOnly = text && normalizePositiveCssLength(text);
	if (widthOnly) return `${widthOnly} solid black`;
	return normalizeBorder(value);
}

function cellsInSameColumns(cells: readonly model.Element[]): model.Element[] {
	const targets = new Set<model.Element>();
	for (const cell of cells) {
		const table = tableForCell(cell);
		if (!table) {
			targets.add(cell);
			continue;
		}
		const slot = locateCell(table, cell);
		if (!slot) {
			targets.add(cell);
			continue;
		}
		const startColumn = slot.columnIndex;
		const endColumn = startColumn + Math.max(1, slot.colspan) - 1;
		for (const row of buildTableMap(table)) {
			for (let column = startColumn; column <= endColumn; column++) {
				const candidate = row[column];
				if (candidate?.isAnchor) targets.add(candidate.cell);
			}
		}
	}
	return [...targets];
}

function tableForCell(cell: model.Element): model.Element | null {
	const row = cell.parent;
	const table = row instanceof model.Element ? row.parent : null;
	return table instanceof model.Element && table.name === TABLE ? table : null;
}

function addCellTable(target: Set<model.Element>, cell: model.Element): void {
	const table = tableForCell(cell);
	if (table) target.add(table);
}

function commonCellAttribute(cells: readonly model.Element[], key: string): unknown {
	if (cells.length === 0) return undefined;
	const first = cells[0]!.getAttribute(key);
	return cells.every(cell => Object.is(cell.getAttribute(key), first)) ? first : undefined;
}

function commonCellBooleanAttribute(cells: readonly model.Element[], key: string): boolean | undefined {
	const common = commonCellAttribute(cells, key);
	if (common === undefined && cells.some(cell => cell.hasAttribute(key))) return undefined;
	return common === true;
}

export interface ResizeColumnOptions {
	readonly width?: string | null;
	readonly column?: number;
}

export class ResizeTableColumnCommand extends Command {
	override execute(options: ResizeColumnOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const width = restrictTableResizeWidth(
			normalizeCssLength(options.width),
			editor.config.get('table.resizeRestrictions'),
		);
		editor.model.change(writer => {
			const context = getSelectedTableContext(editor.model.selection);
			if (!context) return;
			if (!isTableColumnResizeAllowed(context.table, editor.config.get('table.columnResize'))) return;
			const column = clampNonNegativeInt(options.column ?? context.columnIndex);
			const widths = readColumnWidths(context.table, true);
			while (widths.length <= column) widths.push('');
			widths[column] = width ?? '';
			const nextColumnWidths = normalizeColumnWidths(widths);
			const currentColumnWidths = normalizeColumnWidths(context.table.getAttribute(TABLE_COLUMN_WIDTHS));
			if (!sameColumnWidths(currentColumnWidths, nextColumnWidths)) {
				setOrRemoveAttribute(writer, TABLE_COLUMN_WIDTHS, nextColumnWidths, context.table);
			}
			const touched = new Set<model.Element>();
			for (const row of buildTableMap(context.table)) {
				const slot = row[column];
				if (slot?.isAnchor && !touched.has(slot.cell)) {
					touched.add(slot.cell);
					writer.removeAttribute(TABLE_CELL_WIDTH, slot.cell);
				}
			}
			ensureParagraphAfterTable(writer, editor.model.schema, context.table);
		});
	}

	protected _checkEnabled(): boolean {
		if (!this.editor) return false;
		const context = getSelectedTableContext(this.editor.model.selection);
		return Boolean(
			context && isTableColumnResizeAllowed(context.table, this.editor.config.get('table.columnResize')),
		);
	}
}

function sameColumnWidths(left: readonly string[] | null, right: readonly string[] | null): boolean {
	if (left === null || right === null) return left === right;
	if (left.length !== right.length) return false;
	return left.every((width, index) => width === right[index]);
}

export interface ToggleCaptionOptions {
	readonly text?: string;
	readonly force?: boolean;
	readonly position?: 'top' | 'bottom' | 'default' | null;
}

export class ToggleTableCaptionCommand extends Command {
	override execute(options: ToggleCaptionOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const table = getTableFromSelectionOrFirst(editor.model);
			if (!table) return;
			const caption = getCaption(table);
			if ('position' in options)
				setOrRemoveAttribute(writer, TABLE_CAPTION_SIDE, normalizeCaptionSide(options.position), table);
			if (caption && 'text' in options) {
				writer.remove(writer.createRangeIn(caption));
				if (options.text) writer.insertText(options.text, {}, caption, 0);
				selectAfterTable(writer, editor.model.schema, table, caption);
				return;
			}
			if (caption && options.force !== true) {
				writer.remove(caption);
				selectAfterTable(writer, editor.model.schema, table, caption);
				return;
			}
			if (caption) {
				ensureParagraphAfterTable(writer, editor.model.schema, table);
				writer.setSelection(writer.createPositionAt(caption, caption.maxOffset));
				return;
			}
			if (!('position' in options)) {
				setOrRemoveAttribute(writer, TABLE_CAPTION_SIDE, 'bottom', table);
			}
			const next = writer.createElement(TABLE_CAPTION);
			writer.insert(next, table, 0);
			if (options.text) writer.insertText(options.text, {}, next, 0);
			if ('text' in options) selectAfterTable(writer, editor.model.schema, table, next);
			else {
				ensureParagraphAfterTable(writer, editor.model.schema, table);
				writer.setSelection(writer.createPositionAt(next, next.maxOffset));
			}
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getTableFromSelectionOrFirst(this.editor.model));
	}

	protected _getValue(): boolean {
		const table = this.editor ? getTableFromSelectionOrFirst(this.editor.model) : null;
		return Boolean(table && getCaption(table));
	}
}

export class SelectTableRowCommand extends Command {
	override get affectsData(): boolean {
		return false;
	}

	override execute(options: { row?: number } = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const context = getSelectedTableContext(editor.model.selection);
			if (!context) return;
			const row = clampNonNegativeInt(options.row ?? context.rowIndex);
			selectRectangle(writer, context.table, row, 0, row, tableColumnCount(context.table) - 1);
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getSelectedTableContext(this.editor.model.selection));
	}
}

export class SelectTableColumnCommand extends Command {
	override get affectsData(): boolean {
		return false;
	}

	override execute(options: { column?: number } = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const context = getSelectedTableContext(editor.model.selection);
			if (!context) return;
			const column = clampNonNegativeInt(options.column ?? context.columnIndex);
			selectRectangle(writer, context.table, 0, column, getRows(context.table).length - 1, column);
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getSelectedTableContext(this.editor.model.selection));
	}
}

export class ToggleTableHeaderRowCommand extends Command {
	override execute(options: { header?: boolean | null } = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const table = getTableFromSelectionOrFirst(editor.model);
			if (!table) return;
			const firstRow = getRows(table)[0];
			if (!firstRow) return;
			const cells = getCells(firstRow);
			const next = options.header ?? !cells.every(cell => cell.getAttribute(TABLE_CELL_HEADER) === true);
			for (const cell of cells)
				setOrRemoveAttribute(writer, TABLE_CELL_HEADER, next === true ? true : null, cell);
			ensureParagraphAfterTable(writer, editor.model.schema, table);
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getTableFromSelectionOrFirst(this.editor.model));
	}

	protected _getValue(): boolean {
		const table = this.editor ? getTableFromSelectionOrFirst(this.editor.model) : null;
		const firstRow = table ? getRows(table)[0] : null;
		if (!firstRow) return false;
		const cells = getCells(firstRow);
		return cells.length > 0 && cells.every(cell => cell.getAttribute(TABLE_CELL_HEADER) === true);
	}
}

function selectAfterTable(
	writer: model.Writer,
	schema: model.Schema,
	table: model.Element,
	fallbackCaption: model.Element,
): void {
	if (!table.parent) {
		writer.setSelection(writer.createPositionAt(fallbackCaption, fallbackCaption.maxOffset));
		return;
	}
	if ((table.root as { rootName?: string }).rootName === '$graveyard') {
		writer.setSelection(writer.createPositionAt(fallbackCaption, fallbackCaption.maxOffset));
		return;
	}
	const afterTable = writer.createPositionAfter(table);
	const next = afterTable.nodeAfter;
	if (next instanceof model.Element && schema.isBlock(next)) {
		writer.setSelection(writer.createPositionAt(next, 0));
		return;
	}
	if (schema.checkChild(afterTable.parent, 'paragraph')) {
		const paragraph = writer.createElement('paragraph');
		writer.insert(paragraph, afterTable);
		writer.setSelection(writer.createPositionAt(paragraph, 0));
		return;
	}
	writer.setSelection(afterTable);
}

function removeTableAndSelectAfter(writer: model.Writer, schema: model.Schema, table: model.Element): void {
	const parent = table.parent;
	if (!parent || (table.root as { rootName?: string }).rootName === '$graveyard') return;

	const afterTable = writer.createPositionAfter(table);
	const next = afterTable.nodeAfter;
	let selectionTarget: model.Element | null = null;

	if (next instanceof model.Element && schema.isBlock(next)) {
		selectionTarget = next;
	} else if (schema.checkChild(afterTable.parent, 'paragraph')) {
		selectionTarget = writer.createElement('paragraph');
		writer.insert(selectionTarget, afterTable);
	}

	const fallbackOffset = table.startOffset ?? 0;
	writer.remove(table);

	if (selectionTarget) {
		writer.setSelection(writer.createPositionAt(selectionTarget, 0));
		return;
	}

	writer.setSelection(writer.createPositionAt(parent, Math.min(fallbackOffset, parent.maxOffset)));
}

function insertRow(
	writer: model.Writer,
	table: model.Element,
	rowIndex: number,
	columnIndex: number,
	pendingSelectionAttributes: ReadonlyMap<string, unknown> = new Map(),
): void {
	const rows = getRows(table);
	const columns = tableColumnCount(table);
	const target = Math.max(0, Math.min(rowIndex, rows.length));
	const referenceRowIndex = Math.max(0, Math.min(target - 1, rows.length - 1));
	const referenceRow = rows[referenceRowIndex] ?? rows[0];
	const referenceCell = referenceRow
		? (buildTableMap(table)[referenceRowIndex]?.[Math.min(columnIndex, columns - 1)]?.cell ?? null)
		: null;
	const row = referenceRow ? createTableRowLike(writer, referenceRow, columns) : createTableRow(writer, columns);
	const before = rows[target];
	if (before) writer.insert(row, table, before.startOffset ?? target);
	else writer.append(row, table);
	selectCellAt(writer, table, target, Math.min(columnIndex, columns - 1));
	applyInsertedRowSelectionAttributes(writer, referenceCell, pendingSelectionAttributes);
}

function createTableRowLike(writer: model.Writer, referenceRow: model.Element, columns: number): model.Element {
	const row = writer.createElement(TABLE_ROW, copyRowSectionAttributes(referenceRow));
	let coveredColumns = 0;
	for (const referenceCell of getCells(referenceRow)) {
		const colspan = spanValue(referenceCell.getAttribute(TABLE_CELL_COLSPAN));
		const cell = createTableCellLike(writer, referenceCell, colspan > 1 ? { [TABLE_CELL_COLSPAN]: colspan } : {});
		writer.append(cell, row);
		coveredColumns += colspan;
	}
	while (coveredColumns < columns) {
		writer.append(createTableCell(writer), row);
		coveredColumns += 1;
	}
	return row;
}

function copyRowSectionAttributes(row: model.Element): Record<string, unknown> | undefined {
	const attrs: Record<string, unknown> = {};
	const sectionName = row.getAttribute(TABLE_SECTION_NAME);
	if (sectionName !== undefined) attrs[TABLE_SECTION_NAME] = sectionName;
	const sectionAttributes = row.getAttribute(TABLE_SECTION_ATTRIBUTES);
	if (sectionAttributes !== undefined) attrs[TABLE_SECTION_ATTRIBUTES] = sectionAttributes;
	return Object.keys(attrs).length > 0 ? attrs : undefined;
}

function insertColumn(writer: model.Writer, table: model.Element, columnIndex: number): void {
	const map = buildTableMap(table);
	for (const [rowIndex, row] of getRows(table).entries()) {
		const index = findInsertCellIndex(row, columnIndex);
		const referenceSlot = referenceSlotForInsertedColumn(map[rowIndex] ?? [], columnIndex);

		// A row-spanned reference cell already occupies this row in the new
		// column. Do not insert a second cell underneath it.
		if (referenceSlot && !referenceSlot.isAnchor) continue;

		const spanAttributes =
			referenceSlot && referenceSlot.rowspan > 1
				? { [TABLE_CELL_ROWSPAN]: referenceSlot.rowspan }
				: {};
		const inserted = referenceSlot
			? createTableCellLike(writer, referenceSlot.cell, spanAttributes)
			: createTableCell(writer);
		writer.insert(inserted, row, index);
	}
	insertColumnMetadata(writer, table, columnIndex);
}

function insertColumnMetadata(writer: model.Writer, table: model.Element, columnIndex: number): void {
	const widths = readStoredColumnWidths(table);
	if (widths.length > 0) {
		const redistributed = redistributeEqualPercentageColumnWidths(widths, tableColumnCount(table));
		if (redistributed) {
			setOrRemoveAttribute(writer, TABLE_COLUMN_WIDTHS, redistributed, table);
		} else {
			const next = [...widths];
			next.splice(Math.max(0, Math.min(columnIndex, next.length)), 0, '');
			setOrRemoveAttribute(writer, TABLE_COLUMN_WIDTHS, normalizeColumnWidths(next), table);
		}
	}

	const columns = readStoredColumnAttributes(table);
	if (columns.length > 0) {
		const next = columns.map(column => ({ ...column }));
		next.splice(Math.max(0, Math.min(columnIndex, next.length)), 0, {});
		writer.setAttribute(TABLE_COLUMN_ATTRIBUTES, next, table);
	}
}

function createTableCellLike(
	writer: model.Writer,
	referenceCell: model.Element,
	extraAttributes: Record<string, unknown> = {},
): model.Element {
	const attributes = {
		...copyCellPresentationAttributes(referenceCell),
		...extraAttributes,
	};
	const cell = writer.createElement(TABLE_CELL, Object.keys(attributes).length > 0 ? attributes : undefined);
	writer.append(createParagraph(writer), cell);
	return cell;
}

function referenceSlotForInsertedColumn(rowSlots: readonly (TableSlot | undefined)[], columnIndex: number): TableSlot | null {
	const left = columnIndex > 0 ? rowSlots[columnIndex - 1] : null;
	const right = rowSlots[columnIndex] ?? null;
	return left ?? right ?? null;
}

function copyCellPresentationAttributes(cell: model.Element): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	for (const key of [
		TABLE_CELL_BORDER,
		TABLE_CELL_BACKGROUND,
		TABLE_CELL_ALIGNMENT,
		TABLE_CELL_VERTICAL_ALIGNMENT,
		TABLE_CELL_WIDTH,
	] as const) {
		const value = cell.getAttribute(key);
		if (value !== undefined) attrs[key] = value;
	}
	return attrs;
}

const INHERITED_INSERTED_ROW_TEXT_ATTRIBUTES = [
	'fontFamily',
	'fontSize',
	'fontColor',
	'fontBackgroundColor',
	'bold',
	'italic',
	'underline',
	'strikethrough',
] as const;

function applyInsertedRowSelectionAttributes(
	writer: model.Writer,
	referenceCell: model.Element | null,
	pendingSelectionAttributes: ReadonlyMap<string, unknown>,
): void {
	const inherited = collectInheritedTextAttributes(referenceCell);
	for (const key of INHERITED_INSERTED_ROW_TEXT_ATTRIBUTES) {
		const value = pendingSelectionAttributes.get(key) ?? inherited.get(key);
		if (value !== undefined && value !== false && writer.model.schema.checkAttribute('$text', key)) {
			writer.setSelectionAttribute(key, value);
		}
	}
}

function collectInheritedTextAttributes(referenceCell: model.Element | null): Map<string, unknown> {
	const result = new Map<string, unknown>();
	if (!referenceCell) return result;
	let sawText = false;
	const common = new Map<string, unknown>();
	const rejected = new Set<string>();

	const visit = (node: model.Node): void => {
		if (node instanceof model.Text) {
			sawText = true;
			for (const key of INHERITED_INSERTED_ROW_TEXT_ATTRIBUTES) {
				if (rejected.has(key)) continue;
				const value = node.getAttribute(key);
				if (value === undefined || value === false) {
					common.delete(key);
					rejected.add(key);
					continue;
				}
				if (!common.has(key)) {
					common.set(key, value);
					continue;
				}
				if (common.get(key) !== value) {
					common.delete(key);
					rejected.add(key);
				}
			}
			return;
		}
		if (node instanceof model.Element) {
			for (const child of node.getChildren()) visit(child);
		}
	};

	for (const child of referenceCell.getChildren()) visit(child);
	if (!sawText) return result;
	for (const [key, value] of common) result.set(key, value);
	return result;
}

function deleteRow(
	writer: model.Writer,
	schema: model.Schema,
	table: model.Element,
	rowIndex: number,
	columnIndex: number,
): void {
	const rows = getRows(table);
	const row = rows[rowIndex];
	if (!row) return;
	if (rows.length <= 1) {
		removeTableAndSelectAfter(writer, schema, table);
		return;
	}
	const map = buildTableMap(table);
	const carriedCells = moveRowspansAnchoredInDeletedRow(writer, table, row, rowIndex, map);
	// Before removing the row, decrement the rowspan of any cell whose anchor
	// lives in an earlier row but whose span covers the deleted row. Those cells
	// physically remain in their anchor row and must shrink by one.
	const touched = new Set<model.Element>();
	for (const slot of map[rowIndex] ?? []) {
		if (!slot) continue;
		// slot.cell's physical row is its parent. If the cell lives in the row
		// being deleted, it is removed together with the row — skip it.
		const cellPhysicalRow = slot.cell.parent;
		if (cellPhysicalRow === row) continue;
		if (carriedCells.has(slot.cell)) continue;
		if (touched.has(slot.cell)) continue;
		touched.add(slot.cell);
		const rowspan = spanValue(slot.cell.getAttribute(TABLE_CELL_ROWSPAN));
		if (rowspan > 1) setOrRemoveAttribute(writer, TABLE_CELL_ROWSPAN, rowspan - 1, slot.cell);
	}
	writer.remove(row);
	selectCellAt(writer, table, Math.min(rowIndex, rows.length - 2), columnIndex);
}

function moveRowspansAnchoredInDeletedRow(
	writer: model.Writer,
	table: model.Element,
	row: model.Element,
	rowIndex: number,
	map: ReturnType<typeof buildTableMap>,
): Set<model.Element> {
	const nextRow = getRows(table)[rowIndex + 1];
	if (!nextRow) return new Set();
	const moved = new Set<model.Element>();
	const anchors = (map[rowIndex] ?? [])
		.filter(slot => slot?.isAnchor && slot.row === row && spanValue(slot.cell.getAttribute(TABLE_CELL_ROWSPAN)) > 1)
		.sort((a, b) => (a?.columnIndex ?? 0) - (b?.columnIndex ?? 0));

	for (const slot of anchors) {
		if (!slot || moved.has(slot.cell)) continue;
		moved.add(slot.cell);
		const rowspan = spanValue(slot.cell.getAttribute(TABLE_CELL_ROWSPAN));
		setOrRemoveAttribute(writer, TABLE_CELL_ROWSPAN, rowspan - 1, slot.cell);
		const insertionIndex = findInsertCellIndex(nextRow, slot.columnIndex);
		writer.move(writer.createRangeOn(slot.cell), writer.createPositionAt(nextRow, insertionIndex));
	}
	return moved;
}

function deleteColumn(
	writer: model.Writer,
	schema: model.Schema,
	table: model.Element,
	columnIndex: number,
	rowIndex: number,
): void {
	const columns = tableColumnCount(table);
	if (columns <= 1) {
		removeTableAndSelectAfter(writer, schema, table);
		return;
	}
	const touched = new Set<model.Element>();
	for (const rowSlots of buildTableMap(table)) {
		const slot = rowSlots[columnIndex];
		if (!slot || touched.has(slot.cell)) continue;
		touched.add(slot.cell);
		const colspan = spanValue(slot.cell.getAttribute(TABLE_CELL_COLSPAN));
		if (slot.isAnchor && colspan > 1) {
			// Anchor sits in this column but also spans right: shrink it.
			setOrRemoveAttribute(writer, TABLE_CELL_COLSPAN, colspan - 1, slot.cell);
		} else if (slot.isAnchor) {
			// Anchor sits in this column with no horizontal span: remove it.
			writer.remove(slot.cell);
		} else {
			// A colspan from an earlier column projects into this column: shrink
			// the anchor cell rather than removing it (it lives elsewhere).
			const anchorColspan = spanValue(slot.cell.getAttribute(TABLE_CELL_COLSPAN));
			if (anchorColspan > 1) setOrRemoveAttribute(writer, TABLE_CELL_COLSPAN, anchorColspan - 1, slot.cell);
		}
	}
	removeRowsMadeEmptyByColumnDeletion(writer, table);
	deleteColumnMetadata(writer, table, columnIndex);
	selectCellAt(writer, table, rowIndex, Math.min(columnIndex, columns - 2));
}

function deleteColumnMetadata(writer: model.Writer, table: model.Element, columnIndex: number): void {
	const safeIndex = Math.max(0, columnIndex);
	const widths = readStoredColumnWidths(table);
	if (widths.length > 0) {
		const next = [...widths];
		if (safeIndex < next.length) next.splice(safeIndex, 1);
		setOrRemoveAttribute(writer, TABLE_COLUMN_WIDTHS, normalizeColumnWidths(next), table);
	}

	const columns = readStoredColumnAttributes(table);
	if (columns.length > 0) {
		const next = columns.map(column => ({ ...column }));
		if (safeIndex < next.length) next.splice(safeIndex, 1);
		if (next.some(column => Object.keys(column).length > 0)) {
			writer.setAttribute(TABLE_COLUMN_ATTRIBUTES, next, table);
		} else {
			writer.removeAttribute(TABLE_COLUMN_ATTRIBUTES, table);
		}
	}
}

function removeRowsMadeEmptyByColumnDeletion(writer: model.Writer, table: model.Element): void {
	let changed = true;
	while (changed && table.parent) {
		changed = false;
		const rows = getRows(table);
		if (rows.length <= 1) return;
		const map = buildTableMap(table);
		for (let rowIndex = rows.length - 1; rowIndex >= 0; rowIndex--) {
			const row = rows[rowIndex];
			if (!row || getCells(row).length > 0) continue;
			const touched = new Set<model.Element>();
			for (const slot of map[rowIndex] ?? []) {
				if (!slot || touched.has(slot.cell) || slot.cell.parent === row) continue;
				touched.add(slot.cell);
				const rowspan = spanValue(slot.cell.getAttribute(TABLE_CELL_ROWSPAN));
				if (rowspan > 1) setOrRemoveAttribute(writer, TABLE_CELL_ROWSPAN, rowspan - 1, slot.cell);
			}
			writer.remove(row);
			changed = true;
			break;
		}
	}
}

export function selectCellAt(writer: model.Writer, table: model.Element, rowIndex: number, columnIndex: number): void {
	const row = buildTableMap(table)[Math.max(0, rowIndex)];
	const slot = row?.[Math.max(0, columnIndex)] ?? row?.find(Boolean);
	if (slot?.cell?.parent) selectFirstEditablePosition(writer, slot.cell);
}

function findInsertionPosition(document: model.Document, writer: model.Writer): model.Position | null {
	const first = document.selection.getFirstPosition();
	const table = findOutermostTable(first);
	if (table?.parent) return writer.createPositionAfter(table);
	const softBreakSplitPosition = splitSoftBreakParagraphAtPosition(first, writer);
	if (softBreakSplitPosition) return softBreakSplitPosition;
	const root = document.getRoot('main');
	const container = tableInsertionParent(first, root, document.schema);
	if (!container) return null;
	if (!first || first.parent === container)
		return writer.createPositionAt(container, first?.offset ?? container.maxOffset);
	let child: model.Element | null = first.parent instanceof model.Element ? first.parent : null;
	while (child?.parent && child.parent !== container) {
		child = child.parent instanceof model.Element ? child.parent : null;
	}
	if (child?.parent === container && isEmptyInsertionParagraph(child)) {
		const offset = child.startOffset ?? 0;
		writer.remove(child);
		return writer.createPositionAt(container, Math.min(offset, container.maxOffset));
	}
	return child?.parent === container ? writer.createPositionAfter(child) : writer.createPositionAt(container, 'end');
}

function isEmptyInsertionParagraph(element: model.Element): boolean {
	return element.name === 'paragraph' && element.childCount === 0;
}

function splitSoftBreakParagraphAtPosition(position: model.Position | null, writer: model.Writer): model.Position | null {
	if (!position) return null;
	const parent = position.parent;
	if (!(parent instanceof model.Element) || parent.name !== 'paragraph') return null;
	if (position.offset <= 0 || position.offset >= parent.maxOffset) return null;
	if (countDirectChildrenNamed(parent, 'hardBreak') < 2) return null;

	try {
		return writer.split(position).position;
	} catch {
		return null;
	}
}

function countDirectChildrenNamed(element: model.Element, name: string): number {
	let count = 0;
	for (const child of element.getChildren()) {
		if (child instanceof model.Element && child.name === name) count++;
	}
	return count;
}

function tableInsertionParent(
	position: model.Position | null,
	root: model.RootElement | null,
	schema: model.Schema,
): model.Element | model.DocumentFragment | null {
	const tableParent = findOutermostTable(position)?.parent;
	if (tableParent) return tableParent;
	let current: model.Element | model.DocumentFragment | null = position?.parent ?? null;
	while (current) {
		if (schema.checkChild(current, TABLE)) return current;
		current = current.parent ?? null;
	}
	return root;
}

function findOutermostTable(position: model.Position | null): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	let table: model.Element | null = null;
	while (current) {
		if (current instanceof model.Element && current.name === TABLE) table = current;
		current = current.parent ?? null;
	}
	return table;
}

function selectedRectangle(
	table: model.Element,
	cells: model.Element[],
): { minRow: number; maxRow: number; minColumn: number; maxColumn: number } | null {
	const slots = cells
		.map(cell => locateCell(table, cell))
		.filter((slot): slot is NonNullable<typeof slot> => Boolean(slot));
	if (slots.length === 0) return null;
	return {
		minRow: Math.min(...slots.map(slot => slot.rowIndex)),
		maxRow: Math.max(...slots.map(slot => slot.rowIndex + slot.rowspan - 1)),
		minColumn: Math.min(...slots.map(slot => slot.columnIndex)),
		maxColumn: Math.max(...slots.map(slot => slot.columnIndex + slot.colspan - 1)),
	};
}

function isRectangularSelection(
	table: model.Element,
	cells: model.Element[],
	rect: { minRow: number; maxRow: number; minColumn: number; maxColumn: number },
): boolean {
	const selected = new Set(cells);
	const map = buildTableMap(table);
	for (let row = rect.minRow; row <= rect.maxRow; row++) {
		for (let column = rect.minColumn; column <= rect.maxColumn; column++) {
			const slot = map[row]?.[column];
			if (!slot || !selected.has(slot.cell)) return false;
		}
	}
	return true;
}

function isHeaderMergeAllowed(cells: model.Element[]): boolean {
	const hasHeader = cells.some(cell => cell.getAttribute(TABLE_CELL_HEADER) === true);
	const hasData = cells.some(cell => cell.getAttribute(TABLE_CELL_HEADER) !== true);
	return !(hasHeader && hasData);
}

function collectMergePreservedAttributes(cell: model.Element): Map<string, unknown> {
	const out = new Map<string, unknown>();
	const keys = new Set<string>([
		TABLE_CELL_WIDTH,
		TABLE_CELL_BACKGROUND,
		TABLE_CELL_BORDER,
		TABLE_CELL_ALIGNMENT,
		TABLE_CELL_VERTICAL_ALIGNMENT,
		TABLE_CELL_HEADER,
	]);
	for (const [key, value] of cell.getAttributes()) {
		if (keys.has(key)) out.set(key, value);
	}
	return out;
}

function mergedCellWidth(
	table: model.Element,
	cells: readonly model.Element[],
	rect: { readonly minRow: number; readonly maxRow: number; readonly minColumn: number; readonly maxColumn: number },
): string | null {
	if (rect.minColumn === rect.maxColumn) return null;
	const map = buildTableMap(table);
	const selected = new Set(cells);
	const widths: string[] = [];
	const seen = new Set<model.Element>();
	for (let column = rect.minColumn; column <= rect.maxColumn; column++) {
		const slot = map[rect.minRow]?.[column];
		if (!slot?.isAnchor || !selected.has(slot.cell) || seen.has(slot.cell)) return null;
		seen.add(slot.cell);
		const width = normalizeCssLength(slot.cell.getAttribute(TABLE_CELL_WIDTH));
		if (!width) return null;
		widths.push(width);
	}
	return sumCompatibleCssLengths(widths);
}

function sumCompatibleCssLengths(widths: readonly string[]): string | null {
	let unit: string | null = null;
	let sum = 0;
	for (const width of widths) {
		const match = width.match(/^(\d+(?:\.\d+)?)(px|%|em|rem|ch|vw|vh|pt|pc|mm|cm|in|q)$/);
		if (!match) return null;
		unit ??= match[2]!;
		if (unit !== match[2]) return null;
		sum += Number(match[1]);
	}
	if (!unit || !Number.isFinite(sum)) return null;
	return `${Number(sum.toFixed(4))}${unit}`;
}

function applyMergePreservedAttributes(
	writer: model.Writer,
	target: model.Element,
	attributes: ReadonlyMap<string, unknown>,
): void {
	for (const [key, value] of attributes) {
		writer.setAttribute(key, value, target);
	}
}

function normalizeAlignment(value: unknown): 'left' | 'center' | 'right' | null {
	return value === 'left' || value === 'center' || value === 'right' ? value : null;
}

function normalizeCellAlignment(value: unknown): 'left' | 'center' | 'right' | 'justify' | null {
	return value === 'left' || value === 'center' || value === 'right' || value === 'justify' ? value : null;
}

function normalizeCellVerticalAlignment(value: unknown): 'top' | 'middle' | 'bottom' | null {
	return value === 'top' || value === 'middle' || value === 'bottom' ? value : null;
}

function normalizeLayout(value: unknown): 'layout' | null {
	return value === true || value === 'layout' ? 'layout' : null;
}

function clearHeaderCells(writer: model.Writer, table: model.Element): void {
	for (const row of getRows(table)) {
		for (const cell of getCells(row)) {
			setOrRemoveAttribute(writer, TABLE_CELL_HEADER, null, cell);
		}
	}
}

function collectSplitCellAttributes(cell: model.Element): Map<string, unknown> {
	const attributes = new Map<string, unknown>();
	for (const key of [
		TABLE_CELL_ALIGNMENT,
		TABLE_CELL_VERTICAL_ALIGNMENT,
		TABLE_CELL_BACKGROUND,
		TABLE_CELL_BORDER,
		TABLE_CELL_HEADER,
		TABLE_CELL_WIDTH,
	] as const) {
		const value = cell.getAttribute(key);
		if (value !== undefined) attributes.set(key, value);
	}
	return attributes;
}

function serializeSplitCellAttributes(
	attributes: ReadonlyMap<string, unknown>,
): readonly (readonly [string, unknown])[] {
	return [...attributes.entries()];
}

function readMergeHistory(cell: model.Element): Map<string, unknown>[] | null {
	const raw = cell.getAttribute(TABLE_CELL_MERGE_HISTORY);
	if (!Array.isArray(raw)) return null;
	const snapshots: Map<string, unknown>[] = [];
	for (const entry of raw) {
		if (!Array.isArray(entry)) return null;
		const snapshot = new Map<string, unknown>();
		for (const pair of entry) {
			if (!Array.isArray(pair) || typeof pair[0] !== 'string' || pair.length < 2) return null;
			snapshot.set(pair[0], pair[1]);
		}
		snapshots.push(snapshot);
	}
	return snapshots.length > 0 ? snapshots : null;
}

function syncSplitCellAttributes(
	writer: model.Writer,
	cell: model.Element,
	attributes: ReadonlyMap<string, unknown>,
): void {
	for (const key of [
		TABLE_CELL_ALIGNMENT,
		TABLE_CELL_VERTICAL_ALIGNMENT,
		TABLE_CELL_BACKGROUND,
		TABLE_CELL_BORDER,
		TABLE_CELL_HEADER,
		TABLE_CELL_WIDTH,
	] as const) {
		writer.removeAttribute(key, cell);
	}
	applySplitCellAttributes(writer, cell, attributes);
}

function applySplitCellAttributes(
	writer: model.Writer,
	cell: model.Element,
	attributes: ReadonlyMap<string, unknown>,
): void {
	for (const [key, value] of attributes) {
		writer.setAttribute(key, value, cell);
	}
}

function clampPositiveInt(value: unknown, min: number, max: number): number {
	const n = typeof value === 'number' ? value : Number(value);
	if (!Number.isFinite(n)) return min;
	return Math.max(min, Math.min(max, Math.floor(n)));
}

function clampNonNegativeInt(value: unknown): number {
	const n = typeof value === 'number' ? value : Number(value);
	if (!Number.isFinite(n)) return 0;
	return Math.max(0, Math.floor(n));
}

function selectRectangle(
	writer: model.Writer,
	table: model.Element,
	fromRow: number,
	fromColumn: number,
	toRow: number,
	toColumn: number,
): void {
	clearSelectedCells(writer, table);
	const map = buildTableMap(table);
	const minRow = Math.max(0, Math.min(fromRow, toRow));
	const maxRow = Math.min(map.length - 1, Math.max(fromRow, toRow));
	const minColumn = Math.max(0, Math.min(fromColumn, toColumn));
	const maxColumn = Math.max(fromColumn, toColumn);
	const selected = new Set<model.Element>();
	for (let rowIndex = minRow; rowIndex <= maxRow; rowIndex++) {
		const row = map[rowIndex] ?? [];
		for (let column = minColumn; column <= Math.min(maxColumn, row.length - 1); column++) {
			const slot = row[column];
			if (slot?.isAnchor) selected.add(slot.cell);
		}
	}
	for (const cell of selected) writer.setAttribute(TABLE_CELL_SELECTED, true, cell);
	const first = selected.values().next().value as model.Element | undefined;
	if (first) selectFirstEditablePosition(writer, first);
}

function readColumnWidths(table: model.Element, fallbackToCellWidths = false): string[] {
	const raw = table.getAttribute(TABLE_COLUMN_WIDTHS);
	const widths = Array.isArray(raw) ? raw.map(value => (typeof value === 'string' ? value : '')) : [];
	return widths.some(Boolean) || !fallbackToCellWidths ? widths : readColumnWidthsFromCells(table);
}

function readStoredColumnWidths(table: model.Element): string[] {
	const raw = table.getAttribute(TABLE_COLUMN_WIDTHS);
	return Array.isArray(raw) ? raw.map(value => (typeof value === 'string' ? value : '')) : [];
}

function redistributeEqualPercentageColumnWidths(widths: readonly string[], columnCount: number): string[] | null {
	if (columnCount <= 0 || widths.length !== columnCount - 1) return null;
	const percentages = widths.map(readPercentageWidth);
	if (percentages.some(value => value === null)) return null;
	const numeric = percentages as number[];
	if (numeric.length === 0) return null;
	const expected = 100 / numeric.length;
	const sum = numeric.reduce((total, value) => total + value, 0);
	if (Math.abs(sum - 100) > 0.05) return null;
	if (numeric.some(value => Math.abs(value - expected) > 0.05)) return null;
	return Array.from({ length: columnCount }, () => formatPercentageWidth(100 / columnCount));
}

function readPercentageWidth(width: string): number | null {
	const match = width.trim().match(/^(\d+(?:\.\d+)?)%$/);
	if (!match) return null;
	const value = Number(match[1]);
	return Number.isFinite(value) && value > 0 ? value : null;
}

function formatPercentageWidth(value: number): string {
	return `${value.toFixed(4).replace(/\.?0+$/, '')}%`;
}

function readStoredColumnAttributes(table: model.Element): Record<string, string>[] {
	const raw = table.getAttribute(TABLE_COLUMN_ATTRIBUTES);
	if (!Array.isArray(raw)) return [];
	return raw.map(value => (isPlainStringRecord(value) ? { ...value } : {}));
}

function isPlainStringRecord(value: unknown): value is Record<string, string> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	return Object.values(value as Record<string, unknown>).every(item => typeof item === 'string');
}

function readColumnWidthsFromCells(table: model.Element): string[] {
	const map = buildTableMap(table);
	const columnCount = Math.max(0, ...map.map(row => row.length));
	if (columnCount === 0) return [];
	const widths: string[] = [];
	for (const row of map) {
		for (const slot of row) {
			if (!slot?.isAnchor || slot.colspan !== 1) continue;
			const existing = widths[slot.columnIndex];
			if (existing) continue;
			const width = normalizeCssLength(slot.cell.getAttribute(TABLE_CELL_WIDTH));
			if (width) widths[slot.columnIndex] = width;
		}
	}
	for (let column = 0; column < columnCount; column++) {
		if (!widths[column]) return [];
	}
	return widths.slice(0, columnCount);
}

function normalizeCaptionSide(value: unknown): 'bottom' | null {
	return value === 'bottom' ? 'bottom' : null;
}
