// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { ExportWordConfig, WordExportClient, WordExportResult } from './types.js';
import { normalizeFilename } from './exportwordclient.js';
import { inlineStyles, normalizeInlineStylesOptions, type InlineStylesConfigInput } from './inline-styles/index.js';
import { normalizeWordTableBorders } from './tableborders.js';

export interface ExportWordCommandOptions {
	readonly html?: string;
	readonly title?: string;
	readonly creator?: string;
	readonly filename?: string;
	readonly download?: boolean;
	readonly inlineStyles?: InlineStylesConfigInput;
}

export default class ExportWordCommand extends Command {
	constructor(
		private readonly _client: WordExportClient,
		private readonly _config: ExportWordConfig,
	) {
		super();
	}

	override async execute(options: ExportWordCommandOptions = {}): Promise<WordExportResult> {
		const editor = this.editor;
		if (!editor) throw new Error('ExportWordCommand requires an editor');
		const filename = normalizeFilename(
			options.filename ?? this._config.filename ?? options.title ?? this._config.title ?? 'document',
		);
		const sourceHtml = options.html ?? editor.getData();
		const inlineStylesInput = options.inlineStyles !== undefined ? options.inlineStyles : this._config.inlineStyles;
		const inlineStylesOptions = normalizeInlineStylesOptions(inlineStylesInput);
		const html = normalizeWordTableBorders(
			inlineStylesOptions ? inlineStyles(sourceHtml, inlineStylesOptions) : sourceHtml,
		);
		const result = await this._client.exportWord({
			html,
			title: options.title ?? this._config.title,
			creator: options.creator ?? this._config.creator,
			filename,
		});
		const shouldDownload = options.download ?? this._config.download ?? false;
		if (shouldDownload) downloadBlob(result.blob, result.filename);
		return result;
	}
}

export function downloadBlob(blob: Blob, filename: string): void {
	if (typeof document === 'undefined' || typeof URL === 'undefined') return;
	const url = URL.createObjectURL(blob);
	try {
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = filename;
		anchor.rel = 'noopener';
		anchor.style.display = 'none';
		document.body.appendChild(anchor);
		anchor.click();
		anchor.remove();
	} finally {
		URL.revokeObjectURL(url);
	}
}
