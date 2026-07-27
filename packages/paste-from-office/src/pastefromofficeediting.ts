// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ClipboardPipeline } from '@editor-clone/clipboard';
import { detectOfficeHtml } from './detectofficehtml.js';
import { detectGoogleDocsHtml } from './google-docs/detectgoogledocshtml.js';
import { normalizeGoogleDocsHtml } from './google-docs/normalizegoogledocshtml.js';
import { normalizeOfficeHtml } from './normalizeofficehtml.js';

/** Registers Office HTML normalization on the clipboard pipeline. */
export default class PasteFromOfficeEditing extends Plugin {
	static override readonly pluginName = 'PasteFromOfficeEditing';
	static override readonly requires = [ClipboardPipeline];

	override init(): void {
		const editor = this.editor;
		const existing = editor.config.get('clipboard') as Record<string, unknown> | undefined;
		editor.config.set('clipboard', {
			...existing,
			prepareOfficeHtml: (html: string) => (detectOfficeHtml(html) ? normalizeOfficeHtml(html) : html),
			prepareGoogleDocsHtml: (html: string) =>
				detectGoogleDocsHtml(html) ? normalizeGoogleDocsHtml(html) : html,
		});
	}
}
