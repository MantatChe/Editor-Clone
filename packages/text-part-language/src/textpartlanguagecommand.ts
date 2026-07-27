// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { TEXT_PART_DIRECTION, TEXT_PART_LANGUAGE } from './constants.js';
import {
	inferTextPartDirection,
	normalizeTextPartDirection,
	normalizeTextPartLanguageCommandValue,
	readTextPartLanguageOptions,
	type TextPartDirection,
} from './textpartlanguageconfig.js';
import {
	collapsedTextAttribute,
	commonTextAttribute,
	getSelectedTextRanges,
	selectionHasText,
} from './textpartlanguageutils.js';

export interface TextPartLanguageCommandExecuteOptions {
	readonly language?: string | null;
	readonly dir?: TextPartDirection | 'auto' | null;
}

export interface TextPartLanguageCommandValue {
	readonly language: string | null;
	readonly dir: TextPartDirection | null;
}

/** Applies or clears BCP-47 language and direction attributes on selected text. */
export default class TextPartLanguageCommand extends Command {
	override execute(options: TextPartLanguageCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const hasLanguage = Object.prototype.hasOwnProperty.call(options, 'language');
		const option = normalizeTextPartLanguageCommandValue(
			hasLanguage ? options.language : this._getValue().language,
			readTextPartLanguageOptions(editor),
		);
		const clearing = !option;
		const language = option?.language ?? null;
		const dir = language
			? (normalizeTextPartDirection(options.dir, language) ?? option?.dir ?? inferTextPartDirection(language))
			: null;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			if (selection.isCollapsed) {
				if (clearing) {
					writer.removeSelectionAttribute(TEXT_PART_LANGUAGE);
					writer.removeSelectionAttribute(TEXT_PART_DIRECTION);
				} else {
					writer.setSelectionAttribute(TEXT_PART_LANGUAGE, language);
					writer.setSelectionAttribute(TEXT_PART_DIRECTION, dir);
				}
				return;
			}

			const ranges = getSelectedTextRanges(selection);
			for (const range of ranges) {
				if (clearing) {
					writer.removeAttribute(TEXT_PART_LANGUAGE, range);
					writer.removeAttribute(TEXT_PART_DIRECTION, range);
				} else {
					writer.setAttribute(TEXT_PART_LANGUAGE, language, range);
					writer.setAttribute(TEXT_PART_DIRECTION, dir, range);
				}
			}

			const caret = selection.getLastPosition();
			if (caret) writer.setSelection(caret);
			if (clearing || ranges.length === 0) {
				writer.removeSelectionAttribute(TEXT_PART_LANGUAGE);
				writer.removeSelectionAttribute(TEXT_PART_DIRECTION);
			} else {
				writer.setSelectionAttribute(TEXT_PART_LANGUAGE, language);
				writer.setSelectionAttribute(TEXT_PART_DIRECTION, dir);
			}
		});
	}

	protected _getValue(): TextPartLanguageCommandValue {
		const editor = this.editor;
		if (!editor) return { language: null, dir: null };
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			return {
				language: collapsedTextAttribute(selection, TEXT_PART_LANGUAGE),
				dir: collapsedTextAttribute(selection, TEXT_PART_DIRECTION) as TextPartDirection | null,
			};
		}
		return {
			language: commonTextAttribute(selection, TEXT_PART_LANGUAGE),
			dir: commonTextAttribute(selection, TEXT_PART_DIRECTION) as TextPartDirection | null,
		};
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || !editor.model.schema.checkAttribute('$text', TEXT_PART_LANGUAGE)) return false;
		const selection = editor.model.selection;
		return selection.isCollapsed || selectionHasText(selection);
	}
}
