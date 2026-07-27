// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type {
	ImportWordConfig,
	WordImportClient,
	WordImportRequest,
	WordImportResult,
	WordImportSource,
} from './types.js';

export interface ImportWordCommandOptions extends Partial<Omit<WordImportRequest, 'file'>> {
	readonly file?: WordImportSource;
	readonly apply?: boolean;
}

export default class ImportWordCommand extends Command {
	constructor(
		private readonly _client: WordImportClient,
		private readonly _config: ImportWordConfig,
	) {
		super();
	}

	override async execute(options: ImportWordCommandOptions = {}): Promise<WordImportResult> {
		const editor = this.editor;
		if (!editor) throw new Error('ImportWordCommand requires an editor');
		if (!options.file) throw new Error('ImportWordCommand requires a file option');
		const result = await this._client.importWord({
			file: options.file,
			filename: options.filename,
			styleMap: options.styleMap ?? this._config.styleMap,
			includeDefaultStyleMap: options.includeDefaultStyleMap ?? this._config.includeDefaultStyleMap,
			includeEmbeddedStyleMap: options.includeEmbeddedStyleMap ?? this._config.includeEmbeddedStyleMap,
			ignoreEmptyParagraphs: options.ignoreEmptyParagraphs ?? this._config.ignoreEmptyParagraphs,
		});
		if (options.apply ?? this._config.apply ?? true) editor.setData(result.html);
		return result;
	}
}
