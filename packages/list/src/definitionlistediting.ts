// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	DEFINITION_DESCRIPTION_MODEL,
	DEFINITION_LIST_COMMAND,
	DEFINITION_LIST_MODEL,
	DEFINITION_TERM_MODEL,
	INSERT_DEFINITION_LIST_COMMAND,
} from './constants.js';
import { registerDefinitionListConversion } from './definitionlistconversion.js';
import { DefinitionListCommand, InsertDefinitionListCommand } from './definitionlistcommand.js';

/** Semantic definition-list schema, conversion, commands, and keyboard behavior. */
export default class DefinitionListEditing extends Plugin {
	static override readonly pluginName = 'DefinitionListEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register(DEFINITION_LIST_MODEL, {
			allowIn: '$root',
			allowChildren: [DEFINITION_TERM_MODEL, DEFINITION_DESCRIPTION_MODEL],
			isBlock: true,
			isContent: true,
		});
		for (const name of [DEFINITION_TERM_MODEL, DEFINITION_DESCRIPTION_MODEL]) {
			editor.model.schema.register(name, {
				allowIn: DEFINITION_LIST_MODEL,
				allowChildren: ['$text', '$inlineObject'],
				isBlock: true,
				isContent: true,
			});
		}
		registerDefinitionListConversion(editor);
		editor.addCommand(DEFINITION_LIST_COMMAND, new DefinitionListCommand());
		editor.addCommand(INSERT_DEFINITION_LIST_COMMAND, new InsertDefinitionListCommand());
		this._registerKeyboard();
	}

	private _registerKeyboard(): void {
		const view = this.editor.editing.view;
		this.listenTo(
			view,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				if (event.defaultPrevented || event.inputType !== 'insertParagraph') return;
				if (!this._handleEnter()) return;
				event.preventDefault();
				evt.stop();
			},
			{ priority: priorities.high },
		);
		this.listenTo(
			view,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.defaultPrevented || event.isComposing || view.isComposing) return;
				const handled =
					event.key === 'Enter'
						? this._handleEnter()
						: event.key === 'Backspace'
							? this._handleBoundaryBackspace()
							: false;
				if (!handled) return;
				event.preventDefault();
				evt.stop();
			},
			{ priority: priorities.high },
		);
	}

	private _handleEnter(): boolean {
		const editor = this.editor;
		if (!editor.model.selection.isCollapsed) return false;
		const position = editor.model.selection.getFirstPosition();
		const item = findDefinitionItem(position);
		if (!position || !item || position.parent !== item) return false;
		const list = item.parent;
		if (!(list instanceof model.Element) || list.name !== DEFINITION_LIST_MODEL) return false;

		editor.model.change(writer => {
			if (item.isEmpty) {
				const paragraph = writer.createElement('paragraph');
				const listParent = list.parent;
				if (!listParent) return;
				const insertionOffset = (list.startOffset ?? 0) + list.offsetSize;
				writer.insert(paragraph, listParent, insertionOffset);
				writer.remove(item);
				if (list.childCount === 0) writer.remove(list);
				writer.setSelection(writer.createPositionAt(paragraph, 0));
				return;
			}
			const nextName =
				position.offset === item.maxOffset
					? item.name === DEFINITION_TERM_MODEL
						? DEFINITION_DESCRIPTION_MODEL
						: DEFINITION_TERM_MODEL
					: item.name;
			const splitPosition = writer.createPositionAt(item, position.offset);
			const { position: insertion } = writer.split(splitPosition);
			let next = insertion.nodeAfter;
			if (next instanceof model.Element && next.name !== nextName) next = writer.rename(next, nextName);
			if (next instanceof model.Element) writer.setSelection(writer.createPositionAt(next, 0));
		});
		editor.editing.forceRender();
		return true;
	}

	private _handleBoundaryBackspace(): boolean {
		const editor = this.editor;
		if (!editor.model.selection.isCollapsed) return false;
		const position = editor.model.selection.getFirstPosition();
		const item = findDefinitionItem(position);
		if (!position || !item || position.parent !== item || position.offset !== 0) return false;
		const list = item.parent;
		if (!(list instanceof model.Element) || list.name !== DEFINITION_LIST_MODEL) return false;
		const index = list.getChildIndex(item);
		if (index === null) return false;

		editor.model.change(writer => {
			const previous = index > 0 ? list.getChild(index - 1) : null;
			if (previous instanceof model.Element && isDefinitionItem(previous)) {
				const originalEnd = previous.maxOffset;
				while (item.childCount > 0) {
					const child = item.getChild(0);
					if (!child) break;
					writer.move(writer.createRangeOn(child), writer.createPositionAt(previous, 'end'));
				}
				writer.remove(item);
				writer.setSelection(writer.createPositionAt(previous, originalEnd));
				return;
			}
			const parent = list.parent;
			if (!parent) return;
			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, parent, list.startOffset ?? 0);
			while (item.childCount > 0) {
				const child = item.getChild(0);
				if (!child) break;
				writer.move(writer.createRangeOn(child), writer.createPositionAt(paragraph, 'end'));
			}
			writer.remove(item);
			if (list.childCount === 0) writer.remove(list);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});
		editor.editing.forceRender();
		return true;
	}
}

export function findDefinitionItem(position: model.Position | null | undefined): model.Element | null {
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position?.parent ?? null;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && isDefinitionItem(current)) return current;
		current = current.parent ?? null;
	}
	return null;
}

function isDefinitionItem(value: model.Element): boolean {
	return value.name === DEFINITION_TERM_MODEL || value.name === DEFINITION_DESCRIPTION_MODEL;
}
