// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	TABLE,
	TABLE_CAPTION,
	TABLE_CELL,
	TABLE_CELL_COLSPAN,
	TABLE_CELL_ROWSPAN,
	TABLE_CELL_SELECTED,
	TABLE_ROW,
} from './constants.js';

function createPlainParagraph(text = ''): model.Element {
	return new model.Element('paragraph', undefined, text ? [new model.Text(text)] : []);
}

export function createStaticTable(rows: number, columns: number): model.Element {
	const rowCount = Math.max(1, Math.trunc(rows));
	const columnCount = Math.max(1, Math.trunc(columns));
	const rowsElements: model.Element[] = [];
	for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
		rowsElements.push(createStaticTableRow(columnCount));
	}
	return new model.Element(TABLE, undefined, rowsElements);
}

function createStaticTableCell(text = ''): model.Element {
	return new model.Element(TABLE_CELL, undefined, [createPlainParagraph(text)]);
}

function createStaticTableRow(columns: number): model.Element {
	const columnCount = Math.max(1, Math.trunc(columns));
	const cells: model.Element[] = [];
	for (let column = 0; column < columnCount; column++) {
		cells.push(createStaticTableCell());
	}
	return new model.Element(TABLE_ROW, undefined, cells);
}

export interface TableContext {
	readonly table: model.Element;
	readonly row: model.Element;
	readonly cell: model.Element;
	readonly rowIndex: number;
	readonly columnIndex: number;
}

export interface TableSlot {
	readonly table: model.Element;
	readonly row: model.Element;
	readonly cell: model.Element;
	readonly rowIndex: number;
	readonly columnIndex: number;
	readonly rowspan: number;
	readonly colspan: number;
	readonly isAnchor: boolean;
}

export function getRows(table: model.Element): model.Element[] {
	return [...table.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_ROW,
	);
}

export function getCells(row: model.Element): model.Element[] {
	return [...row.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_CELL,
	);
}

export function getCaption(table: model.Element): model.Element | null {
	for (const child of table.getChildren()) {
		if (child instanceof model.Element && child.name === TABLE_CAPTION) return child;
	}
	return null;
}

export function spanValue(value: unknown): number {
	if (typeof value === 'number' && Number.isInteger(value) && value > 0) return Math.min(value, 100);
	if (typeof value === 'string' && /^\d+$/.test(value)) return Math.min(Number(value), 100);
	return 1;
}

export function createParagraph(writer: model.Writer, text = ''): model.Element {
	const paragraph = writer.createElement('paragraph');
	if (text) writer.appendText(text, paragraph);
	return paragraph;
}

export function createTableCell(writer: model.Writer, text = ''): model.Element {
	const cell = writer.createElement(TABLE_CELL);
	writer.append(createParagraph(writer, text), cell);
	return cell;
}

export function createTableRow(writer: model.Writer, columns: number): model.Element {
	const row = writer.createElement(TABLE_ROW);
	for (let column = 0; column < Math.max(1, columns); column++) {
		writer.append(createTableCell(writer), row);
	}
	return row;
}

export function createTable(writer: model.Writer, rows: number, columns: number): model.Element {
	const table = writer.createElement(TABLE);
	for (let row = 0; row < Math.max(1, rows); row++) {
		writer.append(createTableRow(writer, columns), table);
	}
	return table;
}

export function ensureParagraphAfterTable(
	writer: model.Writer,
	schema: model.Schema,
	table: model.Element,
): model.Element | null {
	if (!table.parent) return null;
	if ((table.root as { rootName?: string }).rootName === '$graveyard') return null;
	const afterTable = writer.createPositionAfter(table);
	const next = afterTable.nodeAfter;
	if (next instanceof model.Element && schema.isBlock(next)) return next;
	if (!schema.checkChild(afterTable.parent, 'paragraph')) return null;
	const paragraph = writer.createElement('paragraph');
	writer.insert(paragraph, afterTable);
	return paragraph;
}

export function ensureParagraphBeforeTable(
	writer: model.Writer,
	schema: model.Schema,
	table: model.Element,
): model.Element | null {
	if (!table.parent) return null;
	if ((table.root as { rootName?: string }).rootName === '$graveyard') return null;
	const beforeTable = writer.createPositionBefore(table);
	const previous = beforeTable.nodeBefore;
	if (previous instanceof model.Element && schema.isBlock(previous)) return previous;
	if (!schema.checkChild(beforeTable.parent, 'paragraph')) return null;
	const paragraph = writer.createElement('paragraph');
	writer.insert(paragraph, beforeTable);
	return paragraph;
}

export function ensureCellParagraph(writer: model.Writer, cell: model.Element): model.Element {
	const first = cell.getChild(0);
	if (first instanceof model.Element && first.name === 'paragraph') return first;
	const paragraph = createParagraph(writer);
	writer.insert(paragraph, cell, 0);
	return paragraph;
}

export function buildTableMap(table: model.Element): TableSlot[][] {
	const rows = getRows(table);
	const grid: TableSlot[][] = [];
	rows.forEach((row, rowIndex) => {
		const rowSlots = grid[rowIndex] ?? [];
		grid[rowIndex] = rowSlots;
		let columnIndex = 0;
		for (const cell of getCells(row)) {
			while (rowSlots[columnIndex]) columnIndex += 1;
			const rowspan = spanValue(cell.getAttribute(TABLE_CELL_ROWSPAN));
			const colspan = spanValue(cell.getAttribute(TABLE_CELL_COLSPAN));
			const anchor: TableSlot = { table, row, cell, rowIndex, columnIndex, rowspan, colspan, isAnchor: true };
			for (let dr = 0; dr < rowspan; dr++) {
				const targetRow = rowIndex + dr;
				const target = grid[targetRow] ?? [];
				grid[targetRow] = target;
				for (let dc = 0; dc < colspan; dc++) {
					target[columnIndex + dc] =
						dr === 0 && dc === 0
							? anchor
							: { ...anchor, rowIndex: targetRow, columnIndex: columnIndex + dc, isAnchor: false };
				}
			}
			columnIndex += colspan;
		}
	});
	return grid;
}

export function tableColumnCount(table: model.Element): number {
	return Math.max(1, ...buildTableMap(table).map(row => row.length));
}

export function locateCell(table: model.Element, cell: model.Element): TableSlot | null {
	for (const row of buildTableMap(table)) {
		for (const slot of row) {
			if (slot?.cell === cell && slot.isAnchor) return slot;
		}
	}
	return null;
}

export function findAncestorElement(
	position: model.Position | null,
	predicate: (element: model.Element) => boolean,
): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && predicate(current)) return current;
		current = current.parent ?? null;
	}
	return null;
}

export function findAncestorNamed(position: model.Position | null, name: string): model.Element | null {
	return findAncestorElement(position, element => element.name === name);
}

export function getSelectedTableContext(selection: model.Selection): TableContext | null {
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && selected.name === TABLE) {
		const firstRow = getRows(selected)[0];
		const firstCell = firstRow ? getCells(firstRow)[0] : null;
		if (firstCell) return getTableContextForCell(firstCell);
	}
	const position = selection.getFirstPosition();
	const cell = findAncestorNamed(position, TABLE_CELL);
	if (!cell) return null;
	return getTableContextForCell(cell);
}

export function getTableContextForCell(cell: model.Element): TableContext | null {
	if (cell.name !== TABLE_CELL) return null;
	const row = cell.parent instanceof model.Element && cell.parent.name === TABLE_ROW ? cell.parent : null;
	const table = row?.parent instanceof model.Element && row.parent.name === TABLE ? row.parent : null;
	if (!row || !table) return null;
	const slot = locateCell(table, cell);
	const rowIndex = getRows(table).indexOf(row);
	const columnIndex = slot?.columnIndex ?? Math.max(0, getCells(row).indexOf(cell));
	return { table, row, cell, rowIndex, columnIndex };
}

export function getActiveTableContext(document: model.Document): TableContext | null {
	const fromSelection = getSelectedTableContext(document.selection);
	if (fromSelection) return fromSelection;
	const root = document.getRoot('main');
	if (!root) return null;
	for (const table of collectTables(root)) {
		for (const cell of selectedCells(table)) {
			const context = getTableContextForCell(cell);
			if (context) return context;
		}
	}
	return null;
}

export function getTableFromSelectionOrFirst(document: model.Document): model.Element | null {
	const selected = document.selection.getSelectedElement();
	if (selected instanceof model.Element && selected.name === TABLE) return selected;
	const fromSelection = findAncestorNamed(document.selection.getFirstPosition(), TABLE);
	if (fromSelection) return fromSelection;
	const root = document.getRoot('main');
	if (!root) return null;
	for (const child of root.getChildren()) {
		if (child instanceof model.Element && child.name === TABLE) return child;
	}
	return null;
}

export function collectTables(parent: model.Element | model.DocumentFragment): model.Element[] {
	const out: model.Element[] = [];
	for (const child of parent.getChildren()) {
		if (child instanceof model.Element) {
			if (child.name === TABLE) out.push(child);
			out.push(...collectTables(child));
		}
	}
	return out;
}

export function selectedCells(table: model.Element): model.Element[] {
	const out: model.Element[] = [];
	for (const row of getRows(table)) {
		for (const cell of getCells(row)) {
			if (cell.getAttribute(TABLE_CELL_SELECTED) === true) out.push(cell);
		}
	}
	return out;
}

export function selectedCellsOrCurrent(document: model.Document): model.Element[] {
	const table = getTableFromSelectionOrFirst(document);
	if (!table) return [];
	const selected = selectedCells(table);
	if (selected.length > 0) return selected;
	const current = getSelectedTableContext(document.selection)?.cell;
	return current ? [current] : [];
}

export function clearSelectedCells(writer: model.Writer, table: model.Element): void {
	for (const cell of selectedCells(table)) {
		writer.removeAttribute(TABLE_CELL_SELECTED, cell);
	}
}

export function setOrRemoveAttribute(writer: model.Writer, key: string, value: unknown, item: model.Element): void {
	if (value === null || value === undefined || value === false || value === '' || value === 'default') {
		writer.removeAttribute(key, item);
	} else {
		writer.setAttribute(key, value, item);
	}
}

export function selectFirstEditablePosition(writer: model.Writer, cell: model.Element): void {
	const paragraph = ensureCellParagraph(writer, cell);
	writer.setSelection(writer.createPositionAt(paragraph, 0));
}

export function findInsertCellIndex(row: model.Element, targetColumn: number): number {
	let column = 0;
	const cells = getCells(row);
	for (let index = 0; index < cells.length; index++) {
		const cell = cells[index]!;
		const colspan = spanValue(cell.getAttribute(TABLE_CELL_COLSPAN));
		if (targetColumn <= column) return index;
		if (targetColumn < column + colspan) return index + 1;
		column += colspan;
	}
	return cells.length;
}
