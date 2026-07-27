// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { DEFAULT_STYLE_VALUE } from './constants.js';
import {
	getDefinitionByName,
	getManagedClasses,
	normalizeStyleValue,
	readStyleDefinitions,
	type StyleDefinition,
} from './styleconfig.js';
import {
	getSelectedStyleBlocks,
	readStyleBlockClassString,
	viewElementNameForModelBlock,
	writeStyleBlockClassString,
} from './styleblockutils.js';
import { addClasses, includesAllClasses, normalizeClassList, removeClasses, replaceClasses } from './styleutils.js';

export interface StyleCommandExecuteOptions {
	readonly value?: string;
}

/** Applies or removes configured named classes on selected block elements. */
export default class StyleCommand extends Command {
	override execute(options: StyleCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const definitions = readStyleDefinitions(editor);
		const value = normalizeStyleValue(options.value ?? this.value ?? DEFAULT_STYLE_VALUE, definitions);
		const definition = getDefinitionByName(definitions, value);

		editor.model.change(writer => {
			const originalPosition = editor.model.selection.isCollapsed
				? editor.model.selection.getFirstPosition()
				: null;
			const blocks = getSelectedStyleBlocks(editor.model, editor.model.selection);
			const targetBlocks = getStyleCommandTargetBlocks(blocks, value, definition, definitions);
			if (targetBlocks.length === 0) return;
			if (value === DEFAULT_STYLE_VALUE || !definition) {
				for (const block of targetBlocks) {
					const viewElement = viewElementNameForModelBlock(block);
					const current = normalizeClassList(readStyleBlockClassString(block)).join(' ');
					const next = removeClasses(current, getManagedClasses(definitions, viewElement ?? undefined));
					writeClassAttribute(writer, block, next);
				}
			} else {
				const shouldRemove = targetBlocks.every(block =>
					getActiveDefinitionName(
						readStyleBlockClassString(block),
						viewElementNameForModelBlock(block),
						definitions,
					) === definition.name,
				);

				for (const block of targetBlocks) {
					const current = normalizeClassList(readStyleBlockClassString(block)).join(' ');
					const next = shouldRemove
						? removeClasses(current, getToggleOffClasses(current, definition, definitions))
						: replaceClasses(
								current,
								getManagedClasses(definitions, definition.element),
								definition.classes,
							);
					writeClassAttribute(writer, block, next);
				}
			}

			if (restoreCollapsedSelectionInsideStyledBlock(writer, originalPosition, targetBlocks)) {
				return;
			}

			const last = targetBlocks[targetBlocks.length - 1];
			if (last) {
				const offset = Math.min(
					editor.model.selection.getLastPosition()?.offset ?? last.maxOffset,
					last.maxOffset,
				);
				writer.setSelection(writer.createPositionAt(last, offset));
			}
		});
		this.set('value', value);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const definitions = readStyleDefinitions(editor);
		return getSelectedStyleBlocks(editor.model, editor.model.selection).some(block =>
			isStyleableBlock(block, definitions),
		);
	}

	protected _getValue(): string {
		const editor = this.editor;
		if (!editor) return DEFAULT_STYLE_VALUE;
		const definitions = readStyleDefinitions(editor);
		const block = getSelectedStyleBlocks(editor.model, editor.model.selection)[0];
		if (!block) return DEFAULT_STYLE_VALUE;
		return getActiveDefinitionName(
			readStyleBlockClassString(block),
			viewElementNameForModelBlock(block),
			definitions,
		);
	}
}

function restoreCollapsedSelectionInsideStyledBlock(
	writer: model.Writer,
	originalPosition: model.Position | null,
	targetBlocks: readonly model.Element[],
): boolean {
	if (!originalPosition || !(originalPosition.parent instanceof model.Element)) return false;
	const originalParent = originalPosition.parent;
	if (!originalParent.parent && !(originalParent instanceof model.RootElement)) return false;
	if (!targetBlocks.some(block => block === originalParent || isAncestor(block, originalParent))) {
		return false;
	}
	writer.setSelection(
		writer.createPositionAt(
			originalParent,
			Math.min(originalPosition.offset, originalParent.maxOffset),
		),
	);
	return true;
}

function isAncestor(ancestor: model.Element, descendant: model.Element): boolean {
	let current: model.Element | model.DocumentFragment | null = descendant.parent ?? null;
	while (current instanceof model.Element) {
		if (current === ancestor) return true;
		current = current.parent ?? null;
	}
	return false;
}

export function getActiveDefinitionName(
	classString: unknown,
	elementName: string | null,
	definitions: readonly StyleDefinition[],
): string {
	if (!elementName) return DEFAULT_STYLE_VALUE;
	const active = definitions
		.filter(definition => definition.element === elementName && includesAllClasses(classString, definition.classes))
		.sort((a, b) => b.classes.length - a.classes.length)[0];
	return active?.name ?? DEFAULT_STYLE_VALUE;
}

function writeClassAttribute(
	writer: import('@editor-clone/engine').model.Writer,
	block: import('@editor-clone/engine').model.Element,
	next: string,
): void {
	writeStyleBlockClassString(writer, block, next ? addClasses('', next.split(/\s+/)) : '');
}

function getStyleCommandTargetBlocks(
	blocks: readonly import('@editor-clone/engine').model.Element[],
	value: string,
	definition: StyleDefinition | null,
	definitions: readonly StyleDefinition[],
): import('@editor-clone/engine').model.Element[] {
	if (value !== DEFAULT_STYLE_VALUE && definition) {
		return blocks.filter(block => viewElementNameForModelBlock(block) === definition.element);
	}
	return blocks.filter(block => isStyleableBlock(block, definitions));
}

function isStyleableBlock(
	block: import('@editor-clone/engine').model.Element,
	definitions: readonly StyleDefinition[],
): boolean {
	const viewElement = viewElementNameForModelBlock(block);
	return !!viewElement && definitions.some(definition => definition.element === viewElement);
}

function getToggleOffClasses(
	current: string,
	definition: StyleDefinition,
	definitions: readonly StyleDefinition[],
): readonly string[] {
	const currentClasses = new Set(normalizeClassList(current));
	const classesUsedByOtherActiveDefinitions = new Set<string>();

	for (const other of definitions) {
		if (other.name === definition.name || other.element !== definition.element) continue;
		if (!other.classes.every(className => currentClasses.has(className))) continue;
		for (const className of other.classes) {
			classesUsedByOtherActiveDefinitions.add(className);
		}
	}

	return definition.classes.filter(className => !classesUsedByOtherActiveDefinitions.has(className));
}
