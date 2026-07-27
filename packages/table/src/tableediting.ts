// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	TABLE,
	TABLE_ATTRIBUTES,
	TABLE_CAPTION,
	TABLE_CAPTION_ATTRIBUTE_KEYS,
	TABLE_CELL,
	TABLE_CELL_ATTRIBUTES,
	TABLE_CELL_CUSTOM_ATTRIBUTE_KEYS,
	TABLE_CELL_SELECTED,
	TABLE_ROW,
	TABLE_ROW_ATTRIBUTE_KEYS,
	TABLE_SECTION,
	TABLE_SECTION_ATTRIBUTES,
	TABLE_SECTION_NAME,
} from './constants.js';
import { registerTableDowncast, registerTableUpcast } from './tableconversion.js';
import { tableDefaultConfig } from './tableconfig.js';
import {
	CellPropertiesCommand,
	DeleteTableCommand,
	InsertTableCommand,
	MergeTableCellsCommand,
	ResizeTableColumnCommand,
	SelectTableColumnCommand,
	SelectTableCellsCommand,
	SelectTableRowCommand,
	SplitTableCellCommand,
	TablePropertiesCommand,
	ToggleTableHeaderRowCommand,
	TableRowColumnCommand,
	ToggleTableCaptionCommand,
} from './tablecommands.js';
import {
	buildTableMap,
	clearSelectedCells,
	collectTables,
	createTableCell,
	ensureCellParagraph,
	ensureParagraphAfterTable,
	ensureParagraphBeforeTable,
	getActiveTableContext,
	getCells,
	getRows,
	findAncestorNamed,
	selectFirstEditablePosition,
	selectedCells,
	tableColumnCount,
} from './tableutils.js';

/** Registers table schema, conversion, commands, keyboard navigation, and invariants. */
export default class TableEditing extends Plugin {
	static override readonly pluginName = 'TableEditing';
	static override readonly requires = [ParagraphEditing];

	private _unregisterPostFixer: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;
		editor.config.define(tableDefaultConfig());

		schema.register(TABLE, {
			inheritAllFrom: '$blockObject',
			allowChildren: [TABLE_CAPTION, TABLE_ROW],
			allowAttributes: [...TABLE_ATTRIBUTES, 'class', 'style'],
		});
		schema.register(TABLE_CAPTION, {
			allowIn: TABLE,
			allowChildren: ['$text', '$inlineObject'],
			allowAttributes: [...TABLE_CAPTION_ATTRIBUTE_KEYS],
			isLimit: true,
			isContent: true,
		});
		schema.register(TABLE_ROW, {
			allowIn: TABLE,
			allowChildren: TABLE_CELL,
			allowAttributes: [...TABLE_ROW_ATTRIBUTE_KEYS, TABLE_SECTION_NAME, TABLE_SECTION_ATTRIBUTES],
			isLimit: true,
		});
		schema.register(TABLE_CELL, {
			allowIn: TABLE_ROW,
			allowChildren: ['$block', '$blockObject'],
			allowAttributes: [...TABLE_CELL_ATTRIBUTES, ...TABLE_CELL_CUSTOM_ATTRIBUTE_KEYS],
			isLimit: true,
			isContent: true,
		});
		schema.extend('$block', { allowIn: TABLE_CELL });
		schema.extend('$blockObject', { allowIn: TABLE_CELL });

		registerTableUpcast(editor);
		registerTableDowncast(editor.conversion.dataDowncast, false);
		registerTableDowncast(editor.conversion.editingDowncast, true);
		installTableContentStyles();

		editor.addCommand('insertTable', new InsertTableCommand());
		editor.addCommand('deleteTable', new DeleteTableCommand());
		editor.addCommand('insertTableRowAbove', new TableRowColumnCommand('insertRowAbove'));
		editor.addCommand('insertTableRowBelow', new TableRowColumnCommand('insertRowBelow'));
		editor.addCommand('insertTableColumnLeft', new TableRowColumnCommand('insertColumnLeft'));
		editor.addCommand('insertTableColumnRight', new TableRowColumnCommand('insertColumnRight'));
		editor.addCommand('deleteTableRow', new TableRowColumnCommand('deleteRow'));
		editor.addCommand('deleteTableColumn', new TableRowColumnCommand('deleteColumn'));
		editor.addCommand('selectTableCells', new SelectTableCellsCommand());
		editor.addCommand('selectTableRow', new SelectTableRowCommand());
		editor.addCommand('selectTableColumn', new SelectTableColumnCommand());
		editor.addCommand('mergeTableCells', new MergeTableCellsCommand());
		editor.addCommand('splitTableCell', new SplitTableCellCommand());
		editor.addCommand('tableProperties', new TablePropertiesCommand());
		editor.addCommand('cellProperties', new CellPropertiesCommand());
		editor.addCommand('resizeTableColumn', new ResizeTableColumnCommand());
		editor.addCommand('toggleTableCaption', new ToggleTableCaptionCommand());
		editor.addCommand('toggleTableHeaderRow', new ToggleTableHeaderRowCommand());

		editor.keystrokes.set('Ctrl+Alt+R', { commandName: 'selectTableRow' });
		editor.keystrokes.set('Ctrl+Alt+C', { commandName: 'selectTableColumn' });

		this._registerKeyboardNavigation();
		this._registerTypingSelectionCleanup();
		this._registerPostFixer();
	}

	override afterInit(): void {
		this._extendNestedContentSchema();
	}

	override destroy(): void {
		this._unregisterPostFixer?.();
		this._unregisterPostFixer = null;
		super.destroy();
	}

	private _extendNestedContentSchema(): void {
		const schema = this.editor.model.schema;
		const definitions = [...schema.getDefinitions()].map(def => ({
			name: def.name,
			isBlock: def.isBlock,
			isInline: def.isInline,
			isObject: def.isObject,
		}));
		for (const def of definitions) {
			if (def.name.startsWith('$')) continue;
			if (def.name === TABLE_ROW || def.name === TABLE_CELL || def.name === TABLE_CAPTION) continue;
			if (def.isBlock || def.name === TABLE) schema.extend(def.name, { allowIn: TABLE_CELL });
			if (def.isInline) schema.extend(def.name, { allowIn: TABLE_CAPTION });
		}
	}

	private _registerKeyboardNavigation(): void {
		const view = this.editor.editing.view;
		this.listenTo(
			view,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.isComposing || view.isComposing) return;
				if (event.key === 'ArrowDown' && this._moveOutAfterTableFromLastCell()) {
					event.preventDefault();
					evt.stop();
					return;
				}
				if (event.key !== 'Tab') return;
				const context = getActiveTableContext(this.editor.model);
				if (!context) return;
				if (this._isInsideListItem()) return;
				event.preventDefault();
				evt.stop();
				if (this._moveToAdjacentCell(event.shiftKey)) {
					this.editor.editing.view.scrollToTheSelection();
				}
			},
			{ priority: priorities.high },
		);
	}

	private _moveOutAfterTableFromLastCell(): boolean {
		const selection = this.editor.model.selection;
		if (!selection.isCollapsed) return false;
		const context = getActiveTableContext(this.editor.model);
		if (!context || !isLastCell(context)) return false;
		const position = selection.getFirstPosition();
		if (!isAtEndOfEditableCellContent(position, context.cell)) return false;

		let moved = false;
		this.editor.model.change(writer => {
			const paragraph = ensureParagraphAfterTable(writer, this.editor.model.schema, context.table);
			if (!paragraph) return;
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			moved = true;
		});
		return moved;
	}

	private _registerTypingSelectionCleanup(): void {
		const view = this.editor.editing.view;
		const deleteSelectedCellContents = (event: InputEvent): boolean => {
			if (this.editor.isReadOnly) return false;
			if (!shouldDeleteSelectedTableCellContentsForInput(event, view.isComposing)) return false;
			const root = this.editor.model.getRoot('main');
			if (!root) return false;
			const tables = collectTables(root).filter(table => selectedCells(table).length > 0);
			if (tables.length === 0) return false;
			event.preventDefault();
			this.editor.model.change(writer => {
				let firstSelectedCell: model.Element | null = null;
				for (const table of tables) {
					for (const cell of selectedCells(table)) {
						if (!firstSelectedCell) firstSelectedCell = cell;
						clearTableCellContent(writer, cell);
						writer.removeAttribute(TABLE_CELL_SELECTED, cell);
					}
				}
				if (firstSelectedCell?.parent) selectFirstEditablePosition(writer, firstSelectedCell);
			});
			return true;
		};
		const clear = (event: InputEvent): void => {
			if (!shouldClearTableCellSelectionForInput(event, view.isComposing)) return;
			const root = this.editor.model.getRoot('main');
			if (!root) return;
			const tables = collectTables(root).filter(table => selectedCells(table).length > 0);
			if (tables.length === 0) return;
			this.editor.model.change(
				writer => {
					for (const table of tables) clearSelectedCells(writer, table);
				},
				{ isUndoable: false },
			);
		};

		this.listenTo(
			view,
			'beforeinput',
			(evt, ...args) => {
				if (deleteSelectedCellContents(args[0] as InputEvent)) {
					evt.stop();
					return;
				}
				clear(args[0] as InputEvent);
			},
			{ priority: priorities.high },
		);
		this.listenTo(
			view,
			'input',
			(_evt, ...args) => {
				clear(args[0] as InputEvent);
			},
			{ priority: priorities.high },
		);
	}

	private _isInsideListItem(): boolean {
		let parent: model.Element | model.DocumentFragment | null =
			this.editor.model.selection.getFirstPosition()?.parent ?? null;
		while (parent) {
			if (parent instanceof model.Element && parent.name === 'listItem') return true;
			parent = parent.parent ?? null;
		}
		return false;
	}

	private _moveToAdjacentCell(backward: boolean): boolean {
		let moved = false;
		this.editor.model.change(writer => {
			const context = getActiveTableContext(this.editor.model);
			if (!context) return;
			const map = buildTableMap(context.table);
			const anchors = map
				.flatMap(row => row.filter((slot): slot is NonNullable<typeof slot> => Boolean(slot) && slot.isAnchor))
				.sort((a, b) => a.rowIndex - b.rowIndex || a.columnIndex - b.columnIndex);
			const currentIndex = anchors.findIndex(slot => slot.cell === context.cell);
			const next = anchors[currentIndex + (backward ? -1 : 1)];
			if (next) {
				selectFirstEditablePosition(writer, next.cell);
				moved = true;
				return;
			}
			if (backward) {
				const paragraph = ensureParagraphBeforeTable(writer, this.editor.model.schema, context.table);
				if (paragraph) {
					writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
					moved = true;
				}
				return;
			}
			if (this.editor.config.get('table.allowTabToAddRow') === false) return;
			const row = createRowAfterLast(writer, context.table);
			ensureParagraphAfterTable(writer, this.editor.model.schema, context.table);
			const cell =
				getCells(row)[Math.min(context.columnIndex, tableColumnCount(context.table) - 1)] ?? getCells(row)[0];
			if (cell) {
				selectFirstEditablePosition(writer, cell);
				moved = true;
			}
		});
		return moved;
	}

	private _registerPostFixer(): void {
		this._unregisterPostFixer = this.editor.model.registerPostFixer(writer => {
			const root = this.editor.model.getRoot('main');
			if (!root) return false;
			let changed = false;
			for (const table of collectTables(root)) {
				if (unwrapModelTableSections(writer, table)) changed = true;
				const rows = getRows(table);
				if (rows.length === 0) {
					const row = writer.createElement(TABLE_ROW);
					writer.append(createTableCell(writer), row);
					writer.append(row, table);
					changed = true;
					continue;
				}
				const map = buildTableMap(table);
				for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
					const row = rows[rowIndex]!;
					if (getCells(row).length === 0 && !map[rowIndex]?.some(Boolean)) {
						writer.append(createTableCell(writer), row);
						changed = true;
					}
					for (const cell of getCells(row)) {
						if (cell.isEmpty) {
							ensureCellParagraph(writer, cell);
							changed = true;
						}
					}
				}
			}
			if (clearSelectedCellsOutsideCurrentTable(writer, this.editor.model)) changed = true;
			if (clampTableSelection(writer, this.editor.model.selection)) return true;
			return changed;
		});
	}
}

function unwrapModelTableSections(writer: model.Writer, table: model.Element): boolean {
	let changed = false;
	for (const child of [...table.getChildren()]) {
		if (!(child instanceof model.Element) || child.name !== TABLE_SECTION) continue;
		const insertionIndex = table.getChildIndex(child) ?? table.childCount;
		const sectionName = child.getAttribute(TABLE_SECTION_NAME);
		const sectionAttributes = child.getAttribute(TABLE_SECTION_ATTRIBUTES);
		let offset = insertionIndex;
		for (const row of [...child.getChildren()]) {
			if (!(row instanceof model.Element) || row.name !== TABLE_ROW) continue;
			if (sectionName !== undefined && row.getAttribute(TABLE_SECTION_NAME) === undefined) {
				writer.setAttribute(TABLE_SECTION_NAME, sectionName, row);
			}
			if (sectionAttributes !== undefined && row.getAttribute(TABLE_SECTION_ATTRIBUTES) === undefined) {
				writer.setAttribute(TABLE_SECTION_ATTRIBUTES, sectionAttributes, row);
			}
			writer.move(writer.createRangeOn(row), writer.createPositionAt(table, offset));
			offset++;
		}
		writer.remove(child);
		changed = true;
	}
	return changed;
}

const TABLE_CONTENT_STYLE_ID = 'editor-clone-table-content-styles';
const TABLE_CONTENT_CSS = `
.editor-table:not(.editor-layout-table) {
	word-break: normal;
}

.editor-table-cell {
	overflow-wrap: anywhere;
	word-break: break-word;
}

.editor-table th {
	text-align: left;
}

.editor-table:dir(rtl) th {
	text-align: right;
}

.editor-table-cell > p {
	margin: 0;
	overflow-wrap: anywhere;
	word-break: break-word;
}

.editor-table-cell > p + p {
	margin-top: 1em;
}
`;

function installTableContentStyles(doc?: Document): void {
	const target = doc ?? (typeof document !== 'undefined' ? document : null);
	if (!target) return;
	if (target.getElementById(TABLE_CONTENT_STYLE_ID)) return;
	const style = target.createElement('style');
	style.id = TABLE_CONTENT_STYLE_ID;
	style.textContent = TABLE_CONTENT_CSS.trim();
	target.head.append(style);
}

function shouldClearTableCellSelectionForInput(event: InputEvent, isViewComposing: boolean): boolean {
	if (isViewComposing || event.isComposing) return false;
	if (event.inputType === 'insertCompositionText' || event.inputType === 'deleteCompositionText') return false;
	return event.inputType.startsWith('insert');
}

function shouldDeleteSelectedTableCellContentsForInput(event: InputEvent, isViewComposing: boolean): boolean {
	if (isViewComposing || event.isComposing) return false;
	if (event.inputType === 'deleteCompositionText') return false;
	return event.inputType.startsWith('delete');
}

function clearTableCellContent(writer: model.Writer, cell: model.Element): void {
	for (const child of [...cell.getChildren()]) {
		writer.remove(child);
	}
	writer.append(writer.createElement('paragraph'), cell);
}

function clampTableSelection(writer: model.Writer, selection: model.Selection): boolean {
	const position = selection.getFirstPosition();
	if (!position) return false;
	let parent: model.Element | model.DocumentFragment;
	try {
		parent = position.parent;
	} catch {
		return false;
	}
	if (!(parent instanceof model.Element)) return false;
	if (parent.name !== TABLE && parent.name !== TABLE_ROW) return false;
	const table = parent.name === TABLE ? parent : parent.parent instanceof model.Element ? parent.parent : null;
	if (!table || table.name !== TABLE) return false;
	const firstRow = getRows(table)[0];
	const firstCell = firstRow ? getCells(firstRow)[0] : null;
	if (!firstCell) return false;
	selectFirstEditablePosition(writer, firstCell);
	return true;
}

function clearSelectedCellsOutsideCurrentTable(writer: model.Writer, document: model.Document): boolean {
	const root = document.getRoot('main');
	if (!root) return false;
	const currentTable = findAncestorNamed(document.selection.getFirstPosition(), TABLE);
	let changed = false;
	for (const table of collectTables(root)) {
		if (table === currentTable) continue;
		if (selectedCells(table).length === 0) continue;
		clearSelectedCells(writer, table);
		changed = true;
	}
	return changed;
}

function createRowAfterLast(writer: model.Writer, table: model.Element): model.Element {
	const row = writer.createElement(TABLE_ROW);
	const columns = tableColumnCount(table);
	for (let i = 0; i < columns; i++) writer.append(createTableCell(writer), row);
	writer.append(row, table);
	return row;
}

function isLastCell(context: { readonly table: model.Element; readonly cell: model.Element }): boolean {
	const anchors = buildTableMap(context.table)
		.flatMap(row => row.filter((slot): slot is NonNullable<typeof slot> => Boolean(slot) && slot.isAnchor))
		.sort((a, b) => a.rowIndex - b.rowIndex || a.columnIndex - b.columnIndex);
	return anchors.length > 0 && anchors[anchors.length - 1]?.cell === context.cell;
}

function isAtEndOfEditableCellContent(position: model.Position | null, cell: model.Element): boolean {
	if (!position) return false;
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return false;
	if (parent === cell) return position.offset === cell.maxOffset;
	let current: model.Element | model.DocumentFragment | null = parent;
	let childInCell: model.Element | null = parent;
	while (current && current !== cell) {
		childInCell = current instanceof model.Element ? current : childInCell;
		current = current.parent ?? null;
	}
	if (current !== cell || !childInCell) return false;
	if (position.offset !== parent.maxOffset) return false;
	const childEnd = (childInCell.startOffset ?? 0) + childInCell.offsetSize;
	return childEnd === cell.maxOffset;
}
