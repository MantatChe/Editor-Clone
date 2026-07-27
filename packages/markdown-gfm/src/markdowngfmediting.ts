// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { assertPasteMarkdownConfigCompatible } from '@editor-clone/clipboard';
import MarkdownDataProcessor from './markdowndataprocessor.js';
import { isMarkdownIoEnabled } from './config.js';

/** Swaps in {@link MarkdownDataProcessor} when Markdown I/O is enabled. */
export default class MarkdownGfmEditing extends Plugin {
	static override readonly pluginName = 'MarkdownGfmEditing';

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			markdownIo: {
				enabled: true,
			},
		});

		const markdownIo = editor.config.get('markdownIo');
		if (!isMarkdownIoEnabled(markdownIo)) return;

		assertPasteMarkdownConfigCompatible(editor.config.get('clipboard'), markdownIo);
		editor.data.useProcessor(new MarkdownDataProcessor());
	}
}
