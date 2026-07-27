// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE, CODE_BLOCK_TITLE_ATTRIBUTE } from './constants.js';
import { findCodeBlockAtPosition } from './codeblockutils.js';
import { normalizeCodeBlockLineNumbers, normalizeCodeBlockTitle } from './metadata/codeblockmetadatautils.js';

export interface CodeBlockMetadataCommandExecuteOptions {
	/** Optional code block title/caption. Empty string or null clears the title. */
	readonly title?: string | null;
	/** Enables or disables rendered line numbers for the current code block. */
	readonly lineNumbers?: boolean | null;
}

export interface CodeBlockMetadataCommandValue {
	readonly title: string;
	readonly lineNumbers: boolean;
}

/** Updates non-code metadata on the selected code block. */
export default class CodeBlockMetadataCommand extends Command {
	override execute(options: CodeBlockMetadataCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const block = findCodeBlockAtPosition(editor.model.selection.getFirstPosition());
			if (!block) return;

			if ('title' in options) {
				const title = normalizeCodeBlockTitle(options.title);
				if (title) writer.setAttribute(CODE_BLOCK_TITLE_ATTRIBUTE, title, block);
				else writer.removeAttribute(CODE_BLOCK_TITLE_ATTRIBUTE, block);
			}

			if ('lineNumbers' in options) {
				if (normalizeCodeBlockLineNumbers(options.lineNumbers)) {
					writer.setAttribute(CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE, true, block);
				} else {
					writer.removeAttribute(CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE, block);
				}
			}
		});
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return !!findCodeBlockAtPosition(editor.model.selection.getFirstPosition());
	}

	protected _getValue(): CodeBlockMetadataCommandValue | null {
		const editor = this.editor;
		if (!editor) return null;
		const block = findCodeBlockAtPosition(editor.model.selection.getFirstPosition());
		if (!block) return null;
		return {
			title: normalizeCodeBlockTitle(block.getAttribute(CODE_BLOCK_TITLE_ATTRIBUTE)) ?? '',
			lineNumbers: normalizeCodeBlockLineNumbers(block.getAttribute(CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE)),
		};
	}
}
