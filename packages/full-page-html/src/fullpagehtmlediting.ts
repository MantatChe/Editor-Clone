// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FullPageHtmlDataProcessor from './fullpagehtmldataprocessor.js';
import { isFullPageHtmlEnabled } from './config.js';

/** Swaps in {@link FullPageHtmlDataProcessor} when full-page HTML I/O is enabled. */
export default class FullPageHtmlEditing extends Plugin {
	static override readonly pluginName = 'FullPageHtmlEditing';

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			fullPageHtml: {
				enabled: false,
			},
		});

		if (!isFullPageHtmlEnabled(editor.config.get('fullPageHtml'))) return;
		editor.data.useProcessor(new FullPageHtmlDataProcessor());
	}
}
