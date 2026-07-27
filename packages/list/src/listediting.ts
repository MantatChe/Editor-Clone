// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	BULLETED_LIST,
	DEFAULT_LIST_INDENT,
	LIST_HTML_STYLE_ATTRIBUTE,
	LIST_INDENT_ATTRIBUTE,
	LIST_ITEM_MODEL,
	LIST_MARGIN_LEFT_ATTRIBUTE,
	LIST_MODEL,
	LIST_STYLE_TYPE_ATTRIBUTE,
	LIST_TYPE_ATTRIBUTE,
	MAX_LIST_INDENT,
	NUMBERED_LIST,
} from './constants.js';
import { registerListDowncast, registerListUpcast } from './listconversion.js';
import { normalizeListIndent } from './listconfig.js';
import ListCommand, { unwrapListItems } from './listcommand.js';
import { findListItemAtPosition, findParentList, hasListRelatedPendingOperation, normalizeListContainer } from './listutils.js';
import { registerListMultiblockSchema } from './multiblock/listmultiblockschema.js';

const HTML_COMMENT_MODEL = 'htmlComment';
const HTML_CLASSES_ATTRIBUTE = 'htmlClasses';
const BLOCK_DIRECTION_ATTRIBUTE = 'blockDirection';

/** @internal list containers inspected by the last normalization pass. */
export let listNormalizationInspectionCount = 0;

/** @internal resets {@link listNormalizationInspectionCount} for tests. */
export function __resetListNormalizationInspectionCount(): void {
	listNormalizationInspectionCount = 0;
}

/** Registers basic list schema, conversion, commands, keyboard behavior, and normalization. */
export default class ListEditing extends Plugin {
	static override readonly pluginName = 'ListEditing';
	static override readonly requires = [ParagraphEditing];

	private _unregisterPostFixer: (() => void) | null = null;
	private _forceRenderQueued = false;

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;
		schema.register(LIST_MODEL, {
			allowIn: '$root',
			allowChildren: [LIST_ITEM_MODEL, HTML_COMMENT_MODEL],
			allowAttributes: [
				LIST_TYPE_ATTRIBUTE,
				LIST_STYLE_TYPE_ATTRIBUTE,
				LIST_MARGIN_LEFT_ATTRIBUTE,
				LIST_HTML_STYLE_ATTRIBUTE,
				HTML_CLASSES_ATTRIBUTE,
				BLOCK_DIRECTION_ATTRIBUTE,
			],
			isBlock: true,
		});
		schema.register(LIST_ITEM_MODEL, {
			allowIn: LIST_MODEL,
			allowChildren: ['$text', '$inlineObject'],
			allowAttributes: [LIST_TYPE_ATTRIBUTE, LIST_INDENT_ATTRIBUTE, BLOCK_DIRECTION_ATTRIBUTE],
			isBlock: true,
			isContent: true,
		});
		registerListMultiblockSchema(schema);

		registerListUpcast(editor);
		registerListDowncast(editor.conversion.dataDowncast, false);
		registerListDowncast(editor.conversion.editingDowncast, true);

		editor.addCommand('bulletedList', new ListCommand(BULLETED_LIST));
		editor.addCommand('numberedList', new ListCommand(NUMBERED_LIST));

		this._registerKeyboardHandlers();
		this._registerListPostFixer();
		this._registerStructuralRenderRepair();
	}

	override destroy(): void {
		this._unregisterPostFixer?.();
		this._unregisterPostFixer = null;
		super.destroy();
	}

	private _registerKeyboardHandlers(): void {
		const view = this.editor.editing.view;
		this.listenTo(
			view,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				const handled =
					event.inputType === 'insertParagraph'
						? this._handleEnter()
						: event.inputType === 'insertLineBreak'
							? this._handleTrailingBlockEnter()
							: false;
				if (handled) {
					event.preventDefault();
					evt.stop();
				}
			},
			{ priority: priorities.high },
		);

		this.listenTo(
			view,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.key === 'Backspace' && this._handleBackspace()) {
					event.preventDefault();
					evt.stop();
					return;
				}
				if (event.isComposing || view.isComposing) return;
				if (event.key === 'Enter' && this._handleEnter()) {
					event.preventDefault();
					evt.stop();
					return;
				}
				if (event.key === 'Delete' && this._handleDelete()) {
					event.preventDefault();
					evt.stop();
					return;
				}
				if (shouldHandleListIndentShortcut(event) && this._handleTab(event.shiftKey)) {
					event.preventDefault();
					evt.stop();
				}
			},
			{ priority: priorities.high },
		);
	}

	private _handleEnter(): boolean {
		const editor = this.editor;
		if (!editor.model.selection.isCollapsed) return false;
		const position = editor.model.selection.getFirstPosition();
		const item = findListItemAtPosition(position);
		if (!position || !item) return false;

		if (this._exitTrailingBlockFromListItem(position, item)) {
			return true;
		}

		if (item.isEmpty) {
			if (this._removeEmptyTableCellListBesidePlaceholder(item)) {
				return true;
			}
			this._exitListItem(item);
			return true;
		}

		if (position.parent !== item) {
			return false;
		}

		const activeTextAttributes = collectListEnterTextAttributes(
			position,
			editor.model.selection,
			editor.model.schema,
		);

		editor.model.change(writer => {
			if (position.offset === 0) {
				const list = findParentList(item);
				const itemIndex = list?.getChildIndex(item);
				if (list && itemIndex !== null && itemIndex !== undefined) {
					const previous = writer.createElement(LIST_ITEM_MODEL, {
						[LIST_TYPE_ATTRIBUTE]:
							item.getAttribute(LIST_TYPE_ATTRIBUTE) ?? list.getAttribute(LIST_TYPE_ATTRIBUTE) ?? BULLETED_LIST,
						[LIST_INDENT_ATTRIBUTE]: siblingListItemIndent(item, list),
					});
					writer.insert(previous, list, itemIndex);
					writer.setSelection(writer.createPositionAt(previous, 0));
					applyListEnterTextAttributes(writer, activeTextAttributes);
					return;
				}
			}
			if (position.offset === item.maxOffset) {
				const list = findParentList(item);
				const itemIndex = list?.getChildIndex(item);
				if (list && itemIndex !== null && itemIndex !== undefined) {
					const next = writer.createElement(LIST_ITEM_MODEL, {
						[LIST_TYPE_ATTRIBUTE]:
							item.getAttribute(LIST_TYPE_ATTRIBUTE) ?? list.getAttribute(LIST_TYPE_ATTRIBUTE) ?? BULLETED_LIST,
						[LIST_INDENT_ATTRIBUTE]: siblingListItemIndent(item, list),
					});
					writer.insert(next, list, itemIndex + 1);
					writer.setSelection(writer.createPositionAt(next, 0));
					applyListEnterTextAttributes(writer, activeTextAttributes);
					return;
				}
			}
			const splitPos = writer.createPositionAt(item, Math.min(position.offset, item.maxOffset));
			const { position: insertionPosition } = writer.split(splitPos);
			const next = insertionPosition.nodeAfter;
			if (next instanceof model.Element && next.name === LIST_ITEM_MODEL) {
				writer.setAttribute(LIST_TYPE_ATTRIBUTE, item.getAttribute(LIST_TYPE_ATTRIBUTE) ?? BULLETED_LIST, next);
				writer.setAttribute(
					LIST_INDENT_ATTRIBUTE,
					siblingListItemIndent(item, findParentList(item)),
					next,
				);
				writer.setSelection(writer.createPositionAt(next, 0));
				applyListEnterTextAttributes(writer, activeTextAttributes);
			}
		});
		editor.editing.forceRender();
		return true;
	}

	private _handleTrailingBlockEnter(): boolean {
		const editor = this.editor;
		if (!editor.model.selection.isCollapsed) return false;
		const position = editor.model.selection.getFirstPosition();
		const item = findListItemAtPosition(position);
		if (!position || !item) return false;
		return this._exitTrailingBlockFromListItem(position, item);
	}

	private _handleBackspace(): boolean {
		const editor = this.editor;
		if (!editor.model.selection.isCollapsed) return false;
		const position = editor.model.selection.getFirstPosition();
		if (this._mergeParagraphIntoPreviousListItem(position)) {
			return true;
		}
		const item = findListItemAtPosition(position);
		if (!position || !item || position.offset !== 0) return false;

		// Empty middle list item: remove it and keep the caret in the
		// preceding item. Unwrapping here creates a stray paragraph and can
		// move the previous item out of the list (#11347).
		if (item.isEmpty) {
			if (this._removeEmptyMiddleListItem(item)) {
				return true;
			}
			if (this._removeEmptyTableCellListBesidePlaceholder(item)) {
				return true;
			}
			this._exitListItem(item);
			return true;
		}

		// Non-empty list item at offset 0: outdent or unwrap.
		const indent = normalizeListIndent(item.getAttribute(LIST_INDENT_ATTRIBUTE));
		if (this._outdentStructurallyNestedListItem(item)) {
			return true;
		}
		if (indent > 0) {
			// Outdent one level.
			editor.model.change(writer => {
				writer.setAttribute(LIST_INDENT_ATTRIBUTE, indent - 1, item);
			});
			editor.editing.forceRender();
			return true;
		}

		// At indent 0: unwrap to paragraph.
		this._exitListItem(item);
		return true;
	}

	private _outdentStructurallyNestedListItem(item: model.Element): boolean {
		const nestedList = findParentList(item);
		if (!nestedList) return false;
		const parentItem = nestedList.parent;
		if (!(parentItem instanceof model.Element) || parentItem.name !== LIST_ITEM_MODEL) return false;
		const outerList = parentItem.parent;
		if (!(outerList instanceof model.Element) || outerList.name !== LIST_MODEL) return false;
		const parentIndex = outerList.getChildIndex(parentItem);
		if (parentIndex === null) return false;
		const targetIndent = normalizeListIndent(parentItem.getAttribute(LIST_INDENT_ATTRIBUTE));
		const itemType =
			item.getAttribute(LIST_TYPE_ATTRIBUTE) ??
			nestedList.getAttribute(LIST_TYPE_ATTRIBUTE) ??
			parentItem.getAttribute(LIST_TYPE_ATTRIBUTE) ??
			BULLETED_LIST;

		this.editor.model.change(writer => {
			writer.move(writer.createRangeOn(item), writer.createPositionAt(outerList, parentIndex + 1));
			writer.setAttribute(LIST_TYPE_ATTRIBUTE, itemType, item);
			writer.setAttribute(LIST_INDENT_ATTRIBUTE, targetIndent, item);
			if (nestedList.childCount === 0) writer.remove(nestedList);
			unwrapSoleParagraphInListItem(writer, parentItem);
			writer.setSelection(writer.createPositionAt(item, 0));
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _handleDelete(): boolean {
		const editor = this.editor;
		if (!editor.model.selection.isCollapsed) return false;
		const position = editor.model.selection.getFirstPosition();
		const item = findListItemAtPosition(position);
		if (!position || !item || position.parent !== item || position.offset !== item.maxOffset) return false;

		if (item.isEmpty) {
			if (this._removeEmptyMiddleListItem(item)) {
				return true;
			}
			if (this._removeEmptyTableCellListBesidePlaceholder(item)) {
				return true;
			}
			this._exitListItem(item);
			return true;
		}

		return this._mergeNextContentIntoListItem(item);
	}

	private _handleTab(outdent: boolean): boolean {
		const editor = this.editor;
		const item = findListItemAtPosition(editor.model.selection.getFirstPosition());
		if (!item) return false;
		editor.model.change(writer => {
			const current = normalizeListIndent(item.getAttribute(LIST_INDENT_ATTRIBUTE));
			const next = outdent ? Math.max(0, current - 1) : Math.min(MAX_LIST_INDENT, current + 1);
			writer.setAttribute(LIST_INDENT_ATTRIBUTE, next, item);
			writer.setSelection(
				writer.createPositionAt(
					item,
					Math.min(item.maxOffset, editor.model.selection.getLastPosition()?.offset ?? item.maxOffset),
				),
			);
		});
		editor.editing.forceRender();
		return true;
	}

	private _removeEmptyMiddleListItem(item: model.Element): boolean {
		const list = findParentList(item);
		if (!list) return false;
		const itemIndex = list.getChildIndex(item);
		if (itemIndex === null || itemIndex <= 0 || itemIndex >= list.childCount - 1) return false;

		const previous = list.getChild(itemIndex - 1);
		const next = list.getChild(itemIndex + 1);
		if (!(previous instanceof model.Element) || previous.name !== LIST_ITEM_MODEL) return false;
		if (!(next instanceof model.Element) || next.name !== LIST_ITEM_MODEL) return false;

		this.editor.model.change(writer => {
			writer.remove(item);
			writer.setSelection(writer.createPositionAt(previous, previous.maxOffset));
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _removeEmptyTableCellListBesidePlaceholder(item: model.Element): boolean {
		if (!item.isEmpty) return false;
		const list = findParentList(item);
		const parent = list?.parent;
		if (!list || !(parent instanceof model.Element) || parent.name !== 'tableCell') return false;
		if (list.childCount !== 1 || list.getChild(0) !== item) return false;
		const placeholder = findEmptyParagraphSibling(parent, list);
		if (!placeholder) return false;

		this.editor.model.change(writer => {
			writer.remove(list);
			writer.setSelection(writer.createPositionAt(placeholder, 0));
			clearPendingFormattingAttributes(writer);
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _mergeParagraphIntoPreviousListItem(position: model.Position | null): boolean {
		if (!position || position.offset !== 0) return false;
		const paragraph = position.parent;
		if (!(paragraph instanceof model.Element) || paragraph.name !== 'paragraph') return false;
		const parent = paragraph.parent;
		if (!(parent instanceof model.Element)) return false;
		const paragraphIndex = parent.getChildIndex(paragraph);
		if (paragraphIndex === null || paragraphIndex <= 0) return false;
		const previous = parent.getChild(paragraphIndex - 1);
		if (!(previous instanceof model.Element) || previous.name !== LIST_MODEL) return false;
		const target = getLastListItem(previous);
		if (!target) return false;

		this.editor.model.change(writer => {
			const mergeOffset = target.maxOffset;
			moveChildrenAndRemoveSource(writer, paragraph, target);
			writer.setSelection(writer.createPositionAt(target, mergeOffset));
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _mergeNextContentIntoListItem(item: model.Element): boolean {
		const list = findParentList(item);
		if (!list) return false;
		const itemIndex = list.getChildIndex(item);
		if (itemIndex === null) return false;
		const mergeOffset = item.maxOffset;
		const nextItem = list.getChild(itemIndex + 1);

		if (nextItem instanceof model.Element && nextItem.name === LIST_ITEM_MODEL) {
			this.editor.model.change(writer => {
				moveChildrenAndRemoveSource(writer, nextItem, item);
				writer.setSelection(writer.createPositionAt(item, mergeOffset));
			});
			this.editor.editing.forceRender();
			return true;
		}

		const listParent = list.parent;
		if (!(listParent instanceof model.Element)) return false;
		const listIndex = listParent.getChildIndex(list);
		if (listIndex === null) return false;
		const following = listParent.getChild(listIndex + 1);
		if (!(following instanceof model.Element) || following.name !== 'paragraph') return false;

		this.editor.model.change(writer => {
			moveChildrenAndRemoveSource(writer, following, item);
			writer.setSelection(writer.createPositionAt(item, mergeOffset));
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _exitListItem(item: model.Element): void {
		this.editor.model.change(writer => {
			const paragraphs = unwrapListItems(writer, [item]);
			const paragraph = paragraphs[0];
			if (paragraph) {
				writer.setSelection(writer.createPositionAt(paragraph, 0));
				clearPendingFormattingAttributes(writer);
			}
		});
		this.editor.editing.forceRender();
	}

	private _exitTrailingBlockFromListItem(position: model.Position, item: model.Element): boolean {
		const block = position.parent;
		if (!(block instanceof model.Element)) return false;
		if (block.parent !== item) return false;
		if (block.name !== 'paragraph' || !block.isEmpty || position.offset !== 0) return false;
		if (item.getChildIndex(block) !== item.childCount - 1) return false;

		const list = findParentList(item);
		const listParent = list?.parent;
		if (!list || !listParent) return false;

		if (hasListItemContentBefore(item, block)) {
			this.editor.model.change(writer => {
				const itemIndex = list.getChildIndex(item);
				if (itemIndex === null) return;
				const nextItem = writer.createElement(LIST_ITEM_MODEL, {
					[LIST_TYPE_ATTRIBUTE]: item.getAttribute(LIST_TYPE_ATTRIBUTE) ?? list.getAttribute(LIST_TYPE_ATTRIBUTE) ?? BULLETED_LIST,
					[LIST_INDENT_ATTRIBUTE]: siblingListItemIndent(item, list),
				});
				writer.insert(nextItem, list, itemIndex + 1);
				writer.move(writer.createRangeOn(block), writer.createPositionAt(nextItem, 0));
				writer.setSelection(writer.createPositionAt(block, 0));
				clearPendingFormattingAttributes(writer);
			});
			this.editor.editing.forceRender();
			return true;
		}

		this.editor.model.change(writer => {
			writer.move(writer.createRangeOn(block), writer.createPositionAfter(list));
			writer.setSelection(writer.createPositionAt(block, 0));
			clearPendingFormattingAttributes(writer);
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _registerListPostFixer(): void {
		this._unregisterPostFixer = this.editor.model.registerPostFixer(writer => {
			const root = this.editor.model.getRoot('main');
			if (!root) return false;
			if (!hasListRelatedPendingOperation(this.editor.model) && !hasParagraphWithNestedList(root)) return false;
			let changed = false;
			for (const child of [...root.getChildren()]) {
				if (child instanceof model.Element && child.name === LIST_MODEL) {
					listNormalizationInspectionCount += 1;
					changed = normalizeListContainer(writer, child) || changed;
				} else if (child instanceof model.Element && child.name === 'paragraph') {
					changed = liftNestedListsOutOfParagraph(writer, child) || changed;
				}
			}
			return changed;
		});
	}

	private _registerStructuralRenderRepair(): void {
		this.listenTo(this.editor.model, 'change:data', (_evt, ...args) => {
			const payload = args[0] as { changes?: Array<{ type?: string; name?: string; key?: string }> } | undefined;
			if (
				!payload?.changes?.some(
					change =>
						change.name === LIST_MODEL ||
						change.name === LIST_ITEM_MODEL ||
						change.key === LIST_TYPE_ATTRIBUTE ||
						change.key === LIST_INDENT_ATTRIBUTE,
				)
			)
				return;
			if (this._forceRenderQueued) return;
			this._forceRenderQueued = true;
			queueMicrotask(() => {
				this._forceRenderQueued = false;
				this.editor.editing.forceRender();
			});
		});
	}
}

function getLastListItem(list: model.Element): model.Element | null {
	for (let index = list.childCount - 1; index >= 0; index--) {
		const child = list.getChild(index);
		if (child instanceof model.Element && child.name === LIST_ITEM_MODEL) return child;
	}
	return null;
}


function shouldHandleListIndentShortcut(event: KeyboardEvent): boolean {
	return event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey;
}

function siblingListItemIndent(item: model.Element, list: model.Element | null): number {
	if (list?.parent instanceof model.Element && list.parent.name === LIST_ITEM_MODEL) {
		return DEFAULT_LIST_INDENT;
	}
	return normalizeListIndent(item.getAttribute(LIST_INDENT_ATTRIBUTE));
}

function collectListEnterTextAttributes(
	position: model.Position,
	selection: model.Selection,
	schema: model.Schema,
): Map<string, unknown> {
	const attrs = new Map(
		[...selection.getAttributes()].filter(([key]) => shouldCopyListEnterAttribute(schema, key)),
	);
	if (attrs.size > 0) return attrs;

	const textBefore = position.nodeBefore instanceof model.Text ? position.nodeBefore : null;
	const textAfter = position.nodeAfter instanceof model.Text ? position.nodeAfter : null;
	const source = textBefore ?? textAfter;
	if (!source) return attrs;

	for (const [key, value] of source.getAttributes()) {
		if (!shouldCopyListEnterAttribute(schema, key)) continue;
		attrs.set(key, value);
	}
	return attrs;
}

function applyListEnterTextAttributes(writer: model.Writer, attributes: ReadonlyMap<string, unknown>): void {
	for (const [key, value] of attributes) {
		writer.setSelectionAttribute(key, value);
	}
}

function shouldCopyListEnterAttribute(schema: model.Schema, attributeName: string): boolean {
	return (
		schema.checkAttribute('$text', attributeName) &&
		schema.getAttributeProperties(attributeName).copyOnEnter !== false
	);
}

function hasListItemContentBefore(item: model.Element, block: model.Element): boolean {
	const blockIndex = item.getChildIndex(block);
	if (blockIndex === null || blockIndex <= 0) return false;
	let hasDirectContent = false;
	for (let index = 0; index < blockIndex; index++) {
		const previous = item.getChild(index);
		if (previous instanceof model.Element && previous.name === LIST_MODEL) return false;
		if (isMeaningfulListItemContent(previous)) hasDirectContent = true;
	}
	return hasDirectContent;
}

function isMeaningfulListItemContent(node: model.Node | null | undefined): boolean {
	if (node instanceof model.Text) return node.data.length > 0;
	if (!(node instanceof model.Element)) return false;
	if (node.name === LIST_MODEL) return false;
	if (node.name === 'paragraph') return !node.isEmpty;
	return true;
}

function moveChildrenAndRemoveSource(writer: model.Writer, source: model.Element, target: model.Element): void {
	if (!source.isEmpty) {
		writer.move(writer.createRangeIn(source), writer.createPositionAt(target, 'end'));
	}
	if (source.parent) {
		writer.remove(source);
	}
}

function unwrapSoleParagraphInListItem(writer: model.Writer, item: model.Element): void {
	if (item.childCount !== 1) return;
	const paragraph = item.getChild(0);
	if (!(paragraph instanceof model.Element) || paragraph.name !== 'paragraph') return;
	if (!paragraph.isEmpty) writer.move(writer.createRangeIn(paragraph), writer.createPositionAt(item, 0));
	writer.remove(paragraph);
}

function clearPendingFormattingAttributes(writer: model.Writer): void {
	for (const attributeName of writer.model.schema.getFormattingAttributes()) {
		writer.removeSelectionAttribute(attributeName);
	}
}

function findEmptyParagraphSibling(parent: model.Element, list: model.Element): model.Element | null {
	const listIndex = parent.getChildIndex(list);
	if (listIndex === null) return null;
	for (const index of [listIndex - 1, listIndex + 1]) {
		const sibling = parent.getChild(index);
		if (isEmptyParagraph(sibling)) return sibling;
	}
	for (const sibling of parent.getChildren()) {
		if (sibling !== list && isEmptyParagraph(sibling)) return sibling;
	}
	return null;
}

function isEmptyParagraph(node: model.Node | null | undefined): node is model.Element {
	return node instanceof model.Element && node.name === 'paragraph' && node.isEmpty;
}

function liftNestedListsOutOfParagraph(writer: model.Writer, paragraph: model.Element): boolean {
	const nestedLists = [...paragraph.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === LIST_MODEL,
	);
	if (nestedLists.length === 0) return false;

	let insertPosition = writer.createPositionAfter(paragraph);
	for (const list of nestedLists) {
		writer.move(writer.createRangeOn(list), insertPosition);
		insertPosition = writer.createPositionAfter(list);
	}

	if (paragraph.isEmpty) {
		writer.remove(paragraph);
	}

	return true;
}

function hasParagraphWithNestedList(root: model.RootElement): boolean {
	for (const child of root.getChildren()) {
		if (!(child instanceof model.Element) || child.name !== 'paragraph') continue;
		for (const nested of child.getChildren()) {
			if (nested instanceof model.Element && nested.name === LIST_MODEL) return true;
		}
	}
	return false;
}
