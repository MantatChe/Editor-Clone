// SPDX-License-Identifier: MIT

import { Command, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	ADMONITION_CONTENT_MODEL,
	ADMONITION_ICON_ATTRIBUTE,
	ADMONITION_MODEL,
	ADMONITION_TITLE_MODEL,
	ADMONITION_TYPE_ATTRIBUTE,
} from './constants.js';
import { definitionForType, normalizeType, readAdmonitionConfig } from './admonitionconfig.js';
import { getAdmonitionTitle, getAdmonitionType } from './admonitionconversion.js';

export interface InsertAdmonitionCommandExecuteOptions {
	/** Admonition variant. Defaults to `admonition.defaultType` or `note`. */
	readonly type?: string;
	/** Initial title text. Defaults to the configured variant title. */
	readonly title?: string;
	/** Initial body paragraph text. Defaults to an empty paragraph. */
	readonly content?: string;
	/** Explicit icon metadata. When omitted, the configured variant icon is used in editing UI. */
	readonly icon?: string;
	/** Wrap selected sibling blocks into the admonition body when possible. */
	readonly wrapSelection?: boolean;
}

export interface SetAdmonitionTypeCommandExecuteOptions {
	/** New variant. Invalid values are ignored. */
	readonly type: string;
	/** Optional replacement title. Defaults update only generated/default titles. */
	readonly title?: string;
	/** Explicit icon metadata; pass `null` to clear a previously explicit icon. */
	readonly icon?: string | null;
}

/** Inserts a semantic admonition/callout block with required title and content children. */
export class InsertAdmonitionCommand extends Command {
	override execute(options: InsertAdmonitionCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			const selectedBlocks =
				options.wrapSelection === false ? [] : getSelectedSiblingBlocks(editor.model, selection);
			const insertion =
				selectedBlocks.length > 0
					? insertionBeforeSelectedBlocks(editor.model.schema, selectedBlocks, writer)
					: findAdmonitionInsertionPosition(editor.model, selection, writer);
			if (!insertion || !editor.model.schema.checkChild(insertion.parent, ADMONITION_MODEL)) return;

			const config = readAdmonitionConfig(editor.config.get('admonition'));
			const type = normalizeType(options.type) ?? config.defaultType;
			const definition = definitionForType(config, type);
			const icon = typeof options.icon === 'string' && options.icon.trim() ? options.icon.trim() : undefined;
			const titleText = options.title ?? definition.title;

			const admonition = writer.createElement(ADMONITION_MODEL, {
				[ADMONITION_TYPE_ATTRIBUTE]: type,
				...(icon ? { [ADMONITION_ICON_ATTRIBUTE]: icon } : {}),
			});
			writer.insert(admonition, insertion.parent, insertion.offset);

			const title = writer.createElement(ADMONITION_TITLE_MODEL);
			writer.insert(title, admonition, 0);
			if (titleText) writer.insertText(titleText, {}, title, 0);

			const content = writer.createElement(ADMONITION_CONTENT_MODEL);
			writer.insert(content, admonition, 1);

			if (selectedBlocks.length > 0) {
				for (const block of selectedBlocks) {
					if (!block.parent) continue;
					writer.move(writer.createRangeOn(block), writer.createPositionAt(content, 'end'));
				}
			} else {
				const paragraph = writer.createElement('paragraph');
				writer.insert(paragraph, content, 0);
				if (options.content !== undefined) writer.insertText(options.content, {}, paragraph, 0);
			}

			writer.setSelection(writer.createPositionAt(title, title.maxOffset));
		});
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return !!findAdmonitionInsertionPosition(editor.model, editor.model.selection, null);
	}
}

/** Changes the selected/enclosing admonition variant and associated metadata. */
export class SetAdmonitionTypeCommand extends Command {
	override execute(options: SetAdmonitionTypeCommandExecuteOptions): void {
		const editor = this.editor;
		if (!editor) return;
		const type = normalizeType(options?.type);
		if (!type) return;

		editor.model.change(writer => {
			const admonition = findEnclosingAdmonition(editor.model.selection.getFirstPosition());
			if (!admonition) return;

			const config = readAdmonitionConfig(editor.config.get('admonition'));
			const previousType = getAdmonitionType(admonition, editor);
			const previousDefinition = definitionForType(config, previousType);
			const nextDefinition = definitionForType(config, type);
			const title = getAdmonitionTitle(admonition);
			const previousTitle = title ? titleText(title) : '';

			writer.setAttribute(ADMONITION_TYPE_ATTRIBUTE, type, admonition);
			if ('icon' in options) {
				if (typeof options.icon === 'string' && options.icon.trim()) {
					writer.setAttribute(ADMONITION_ICON_ATTRIBUTE, options.icon.trim(), admonition);
				} else {
					writer.removeAttribute(ADMONITION_ICON_ATTRIBUTE, admonition);
				}
			}

			if (title) {
				if (options.title !== undefined) {
					replaceTitleText(writer, title, options.title);
				} else if (previousTitle === previousDefinition.title || previousTitle.length === 0) {
					replaceTitleText(writer, title, nextDefinition.title);
				}
			}
		});
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return !!findEnclosingAdmonition(editor.model.selection.getFirstPosition());
	}

	protected _getValue(): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const admonition = findEnclosingAdmonition(editor.model.selection.getFirstPosition());
		return admonition ? getAdmonitionType(admonition, editor) : null;
	}
}

export function findEnclosingAdmonition(position: model.Position | null | undefined): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && current.name === ADMONITION_MODEL) return current;
		current = current.parent ?? null;
	}
	return null;
}

function findAdmonitionInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer | null,
): model.Position | null {
	const first = selection.getFirstPosition();
	const root = document.getRoot('main');
	if (!root) return null;
	if (!first)
		return writer ? writer.createPositionAt(root, 'end') : model.Position.fromParentAndOffset(root, root.maxOffset);

	let parent: model.Element | model.DocumentFragment;
	try {
		parent = first.parent;
	} catch {
		return null;
	}

	if (document.schema.checkChild(parent, ADMONITION_MODEL)) {
		return writer
			? writer.createPositionAt(parent, first.offset)
			: model.Position.fromParentAndOffset(parent, first.offset);
	}

	const block = nearestInsertionBlock(first, document.schema);
	if (block?.parent && document.schema.checkChild(block.parent, ADMONITION_MODEL)) {
		return writer
			? writer.createPositionAfter(block)
			: model.Position.fromParentAndOffset(block.parent, (block.startOffset ?? 0) + block.offsetSize);
	}

	return document.schema.checkChild(root, ADMONITION_MODEL)
		? writer
			? writer.createPositionAt(root, 'end')
			: model.Position.fromParentAndOffset(root, root.maxOffset)
		: null;
}

function insertionBeforeSelectedBlocks(
	schema: model.Schema,
	blocks: readonly model.Element[],
	writer: model.Writer,
): model.Position | null {
	const first = blocks[0];
	if (!first?.parent || !schema.checkChild(first.parent, ADMONITION_MODEL)) return null;
	return writer.createPositionBefore(first);
}

function getSelectedSiblingBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	if (selection.isCollapsed) return [];
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	for (const range of selection.getRanges()) {
		if (
			range.start.parent === range.end.parent &&
			document.schema.checkChild(range.start.parent, ADMONITION_MODEL)
		) {
			for (const child of range.start.parent.getChildren()) {
				if (!(child instanceof model.Element) || !document.schema.isBlock(child) || seen.has(child)) continue;
				const start = child.startOffset ?? 0;
				const end = child.endOffset ?? start + child.offsetSize;
				if (start >= range.start.offset && end <= range.end.offset) {
					seen.add(child);
					blocks.push(child);
				}
			}
			continue;
		}

		const startBlock = nearestInsertionBlock(range.start, document.schema);
		const endBlock = nearestInsertionBlock(range.end, document.schema) ?? startBlock;
		if (!startBlock || !endBlock || startBlock.parent !== endBlock.parent) continue;
		const parent = startBlock.parent;
		if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) continue;
		if (!document.schema.checkChild(parent, ADMONITION_MODEL)) continue;
		const startIndex = parent.getChildIndex(startBlock);
		const endIndex = parent.getChildIndex(endBlock);
		if (startIndex === null || endIndex === null) continue;
		for (let i = Math.min(startIndex, endIndex); i <= Math.max(startIndex, endIndex); i++) {
			const child = parent.getChild(i);
			if (child instanceof model.Element && document.schema.isBlock(child) && !seen.has(child)) {
				seen.add(child);
				blocks.push(child);
			}
		}
	}
	return blocks;
}

function nearestInsertionBlock(position: model.Position, schema: model.Schema): model.Element | null {
	let current: model.Element | model.DocumentFragment;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	if (current instanceof model.Element && schema.isBlock(current)) return current;

	let node: model.Element | model.DocumentFragment | null = current;
	while (node) {
		if (node instanceof model.Element && schema.isBlock(node)) return node;
		if (node instanceof model.Element && (node.name === ADMONITION_CONTENT_MODEL || node.name === ADMONITION_MODEL))
			return null;
		node = node.parent ?? null;
	}
	return null;
}

/** Repairs a malformed admonition subtree after structural editing/paste. */
export function fixAdmonitionStructure(writer: model.Writer, admonition: model.Element, editor: Editor): boolean {
	const config = readAdmonitionConfig(editor.config.get('admonition'));
	const rawType = normalizeType(admonition.getAttribute(ADMONITION_TYPE_ATTRIBUTE));
	const type = rawType ?? config.defaultType;
	if (rawType !== type) {
		writer.setAttribute(ADMONITION_TYPE_ATTRIBUTE, type, admonition);
		return true;
	}

	const first = admonition.getChild(0);
	if (!(first instanceof model.Element) || first.name !== ADMONITION_TITLE_MODEL) {
		const title = writer.createElement(ADMONITION_TITLE_MODEL);
		writer.insert(title, admonition, 0);
		writer.insertText(definitionForType(config, type).title, {}, title, 0);
		return true;
	}

	const second = admonition.getChild(1);
	if (!(second instanceof model.Element) || second.name !== ADMONITION_CONTENT_MODEL) {
		const content = writer.createElement(ADMONITION_CONTENT_MODEL);
		writer.insert(content, admonition, 1);
		return true;
	}

	if (admonition.childCount > 2) {
		const stray = admonition.getChild(2);
		if (stray) {
			writer.move(writer.createRangeOn(stray), writer.createPositionAt(second, 'end'));
			return true;
		}
	}

	if (second.isEmpty) {
		const paragraph = writer.createElement('paragraph');
		writer.insert(paragraph, second, 0);
		return true;
	}

	return clampSelectionFromAdmonitionShell(writer, admonition, first, second);
}

function clampSelectionFromAdmonitionShell(
	writer: model.Writer,
	admonition: model.Element,
	title: model.Element,
	content: model.Element,
): boolean {
	const position = writer.model.selection.getFirstPosition();
	if (!position) return false;
	let parent: model.Element | model.DocumentFragment;
	try {
		parent = position.parent;
	} catch {
		return false;
	}
	if (parent !== admonition) return false;
	if (position.offset <= 1) {
		writer.setSelection(writer.createPositionAt(title, Math.min(title.maxOffset, 0)));
		return true;
	}
	const firstContentChild = content.getChild(0);
	if (firstContentChild instanceof model.Element) {
		writer.setSelection(writer.createPositionAt(firstContentChild, 0));
		return true;
	}
	writer.setSelection(writer.createPositionAt(content, 0));
	return true;
}

function replaceTitleText(writer: model.Writer, title: model.Element, text: string): void {
	if (!title.isEmpty) writer.remove(writer.createRangeIn(title));
	if (text) writer.insertText(text, {}, title, 0);
}

function titleText(title: model.Element): string {
	let text = '';
	for (const child of title.getChildren()) {
		if (child instanceof model.Text) text += child.data;
	}
	return text;
}
