// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { HttpPdfExportClient } from './exportpdfclient.js';
import ExportPdfCommand from './exportpdfcommand.js';
import type { ExportPdfConfig, PdfMargins, PdfPageSize } from './types.js';

/** Registers the `exportPdf` command backed by a configurable export server. */
export default class ExportPdf extends Plugin {
	static override readonly pluginName = 'ExportPdf';

	override init(): void {
		this.editor.config.define({
			exportPdf: {
				endpoint: undefined,
				client: undefined,
				filename: undefined,
				title: undefined,
				creator: undefined,
				pageSize: undefined,
				margins: undefined,
				header: undefined,
				footer: undefined,
				download: false,
			} satisfies ExportPdfConfig,
		});

		const config = readExportPdfConfig(this.editor.config.get('exportPdf'));
		const client = config.client ?? (config.endpoint ? new HttpPdfExportClient(config.endpoint) : null);
		if (!client) throw new Error('ExportPdf requires exportPdf.endpoint or exportPdf.client');
		this.editor.addCommand('exportPdf', new ExportPdfCommand(client, config));
	}
}

export function readExportPdfConfig(raw: unknown): ExportPdfConfig {
	const value = raw && typeof raw === 'object' ? (raw as ExportPdfConfig) : {};
	return {
		endpoint: normalizeText(value.endpoint),
		client: isClientLike(value.client) ? value.client : undefined,
		filename: normalizeText(value.filename),
		title: normalizeText(value.title),
		creator: normalizeText(value.creator),
		pageSize: normalizePageSize(value.pageSize),
		margins: normalizeMargins(value.margins),
		header: normalizeText(value.header),
		footer: normalizeText(value.footer),
		download: value.download === true,
	};
}

function normalizeText(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const text = value.replace(/[\u0000-\u001f\u007f]/gu, '').trim();
	return text ? text : undefined;
}

function normalizePageSize(value: unknown): PdfPageSize | undefined {
	if (value === 'A4' || value === 'LETTER' || value === 'LEGAL') return value;
	if (
		Array.isArray(value) &&
		value.length === 2 &&
		value.every(item => typeof item === 'number' && Number.isFinite(item) && item >= 144 && item <= 2880)
	) {
		return [value[0], value[1]];
	}
	return undefined;
}

function normalizeMargins(value: unknown): number | PdfMargins | undefined {
	if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 720) return value;
	if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
	const margins = value as PdfMargins;
	return {
		top: normalizeMargin(margins.top),
		right: normalizeMargin(margins.right),
		bottom: normalizeMargin(margins.bottom),
		left: normalizeMargin(margins.left),
	};
}

function normalizeMargin(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 720 ? value : undefined;
}

function isClientLike(value: unknown): value is NonNullable<ExportPdfConfig['client']> {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as ExportPdfConfig['client'])?.exportPdf === 'function'
	);
}
