// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { MATH_BLOCK_MODEL, MATH_COMMAND, MATH_INLINE_MODEL, MATH_SOURCE_ATTRIBUTE } from './constants.js';
import {
	mathDisplayToModel,
	mathModelToDisplay,
	normalizeMathDisplay,
	normalizeMathSource,
	type MathDisplayMode,
} from './mathutils.js';

export interface MathCommandExecuteOptions {
	readonly source?: string | null;
	readonly display?: MathDisplayMode | boolean | null;
}

export interface MathCommandValue {
	readonly source: string;
	readonly display: MathDisplayMode;
}

/** Inserts or updates inline and block TeX formulas. */
export default class MathCommand extends Command {
	override execute(options: MathCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const source = normalizeMathSource(options.source);
		if (!source) return;
		const display = normalizeMathDisplay(options.display);

		let changed = false;
		editor.model.change(writer => {
			const selected = findSelectedMathElement(editor.model.selection);
			if (selected) {
				changed = updateOrReplaceSelectedMath(editor.model, selected, source, display, writer);
				return;
			}

			if (display === 'block') {
				const position = findBlockInsertionPosition(editor.model, editor.model.selection, writer);
				if (!position) return;
				const formula = writer.createElement(MATH_BLOCK_MODEL, { [MATH_SOURCE_ATTRIBUTE]: source });
				writer.insert(formula, position);
				writer.setSelection(writer.createPositionAfter(formula));
				changed = true;
				return;
			}

			const position = editor.model.selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			if (!editor.model.selection.isCollapsed) {
				for (const range of [...editor.model.selection.getRanges()]) writer.remove(range);
			}
			const refreshed = editor.model.selection.getFirstPosition() ?? position;
			if (!(refreshed.parent instanceof model.Element)) return;
			if (!editor.model.schema.checkChild(refreshed.parent, MATH_INLINE_MODEL)) return;
			const formula = writer.createElement(MATH_INLINE_MODEL, { [MATH_SOURCE_ATTRIBUTE]: source });
			writer.insert(formula, refreshed);
			writer.setSelection(writer.createPositionAfter(formula));
			changed = true;
		});

		if (changed) editor.editing.forceRender();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (findSelectedMathElement(editor.model.selection)) return true;
		const position = editor.model.selection.getFirstPosition();
		const root = editor.model.getRoot('main');
		const inlineOk =
			!!position &&
			position.parent instanceof model.Element &&
			editor.model.schema.checkChild(position.parent, MATH_INLINE_MODEL);
		const blockOk = !!root && editor.model.schema.checkChild(root, MATH_BLOCK_MODEL);
		return inlineOk || blockOk;
	}

	protected _getValue(): MathCommandValue | null {
		const editor = this.editor;
		if (!editor) return null;
		const selected = findSelectedMathElement(editor.model.selection);
		if (!selected) return null;
		return {
			source: normalizeMathSource(selected.getAttribute(MATH_SOURCE_ATTRIBUTE)) ?? '',
			display: mathModelToDisplay(selected.name),
		};
	}
}

function updateOrReplaceSelectedMath(
	document: model.Document,
	selected: model.Element,
	source: string,
	display: MathDisplayMode,
	writer: model.Writer,
): boolean {
	if (mathModelToDisplay(selected.name) === display) {
		writer.setAttribute(MATH_SOURCE_ATTRIBUTE, source, selected);
		writer.setSelection(writer.createPositionAfter(selected));
		return true;
	}

	const replacementName = mathDisplayToModel(display);
	if (replacementName === MATH_BLOCK_MODEL) {
		const selectedParent = selected.parent;
		const anchor =
			selected.name === MATH_BLOCK_MODEL ? selected : selectedParent ? findAncestorBlock(selectedParent) : null;
		if (!anchor?.parent || !document.schema.checkChild(anchor.parent, MATH_BLOCK_MODEL)) return false;
		const formula = writer.createElement(MATH_BLOCK_MODEL, { [MATH_SOURCE_ATTRIBUTE]: source });
		writer.insert(formula, writer.createPositionAfter(anchor));
		writer.remove(selected);
		writer.setSelection(writer.createPositionAfter(formula));
		return true;
	}

	const parent = selected.parent;
	if (!parent || !document.schema.checkChild(parent, 'paragraph')) return false;
	const paragraph = writer.createElement('paragraph');
	if (!document.schema.checkChild(paragraph, MATH_INLINE_MODEL)) return false;
	const formula = writer.createElement(MATH_INLINE_MODEL, { [MATH_SOURCE_ATTRIBUTE]: source });
	writer.insert(formula, writer.createPositionAt(paragraph, 0));
	writer.insert(paragraph, writer.createPositionBefore(selected));
	writer.remove(selected);
	writer.setSelection(writer.createPositionAfter(formula));
	return true;
}

export function findSelectedMathElement(selection: model.Selection): model.Element | null {
	const selected = selection.getSelectedElement();
	if (isMathElement(selected)) return selected;
	const position = selection.getFirstPosition();
	if (isMathElement(position?.parent)) return position.parent;
	return null;
}

function isMathElement(value: unknown): value is model.Element {
	return value instanceof model.Element && (value.name === MATH_INLINE_MODEL || value.name === MATH_BLOCK_MODEL);
}

function findBlockInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer,
): model.Position | null {
	const selected = selection.getSelectedElement();
	if (
		selected instanceof model.Element &&
		selected.parent &&
		document.schema.checkChild(selected.parent, MATH_BLOCK_MODEL)
	) {
		return writer.createPositionAfter(selected);
	}

	const position = selection.getFirstPosition();
	if (!position) return null;
	const block = findAncestorBlock(position.parent);
	if (block?.parent && document.schema.checkChild(block.parent, MATH_BLOCK_MODEL)) {
		return writer.createPositionAfter(block);
	}
	const root = document.getRoot('main');
	return root && document.schema.checkChild(root, MATH_BLOCK_MODEL) ? writer.createPositionAt(root, 'end') : null;
}

function findAncestorBlock(element: model.Element | model.DocumentFragment): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = element;
	while (current instanceof model.Element) {
		if (current.name === 'paragraph' || /^heading/.test(current.name)) return current;
		if (current.name === MATH_BLOCK_MODEL) return current;
		current = current.parent;
	}
	return null;
}

export { MATH_COMMAND };
