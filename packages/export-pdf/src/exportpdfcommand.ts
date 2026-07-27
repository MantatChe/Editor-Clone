// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { normalizeFilename } from './exportpdfclient.js';
import type { ExportPdfConfig, PdfExportClient, PdfExportResult } from './types.js';

export interface ExportPdfCommandOptions {
	readonly html?: string;
	readonly title?: string;
	readonly creator?: string;
	readonly filename?: string;
	readonly pageSize?: ExportPdfConfig['pageSize'];
	readonly margins?: ExportPdfConfig['margins'];
	readonly header?: string;
	readonly footer?: string;
	readonly download?: boolean;
}

export default class ExportPdfCommand extends Command {
	constructor(
		private readonly _client: PdfExportClient,
		private readonly _config: ExportPdfConfig,
	) {
		super();
	}

	override async execute(options: ExportPdfCommandOptions = {}): Promise<PdfExportResult> {
		const editor = this.editor;
		if (!editor) throw new Error('ExportPdfCommand requires an editor');
		const filename = normalizeFilename(
			options.filename ?? this._config.filename ?? options.title ?? this._config.title ?? 'document',
		);
		const result = await this._client.exportPdf({
			html: options.html ?? editor.getData(),
			title: options.title ?? this._config.title,
			creator: options.creator ?? this._config.creator,
			filename,
			pageSize: options.pageSize ?? this._config.pageSize,
			margins: options.margins ?? this._config.margins,
			header: options.header ?? this._config.header,
			footer: options.footer ?? this._config.footer,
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
