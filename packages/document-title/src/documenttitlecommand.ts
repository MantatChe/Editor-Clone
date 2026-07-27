// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { normalizeDocumentTitle } from './documenttitleutils.js';

export interface DocumentTitleCommandOptions {
	readonly title?: string | null;
}

/** Sets or clears the document title metadata. */
export default class DocumentTitleCommand extends Command {
	override execute(input: string | null | DocumentTitleCommandOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const title = typeof input === 'string' || input === null ? input : input.title;
		const plugin = editor.plugins.get('DocumentTitleEditing') as
			| { setManualTitle: (title: string | null) => void }
			| undefined;
		plugin?.setManualTitle(normalizeDocumentTitle(title));
	}

	protected _getValue(): string | null {
		const plugin = this.editor?.plugins.get('DocumentTitleEditing') as { title: string | null } | undefined;
		return plugin?.title ?? null;
	}

	protected _checkEnabled(): boolean {
		return !!this.editor;
	}
}
