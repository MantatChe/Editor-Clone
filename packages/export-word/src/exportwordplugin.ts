// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ExportWordCommand from './exportwordcommand.js';
import { HttpWordExportClient } from './exportwordclient.js';
import type { ExportWordConfig } from './types.js';
import { normalizeInlineStylesOptions } from './inline-styles/index.js';

/** Registers the `exportWord` command backed by a configurable export server. */
export default class ExportWord extends Plugin {
	static override readonly pluginName = 'ExportWord';

	override init(): void {
		this.editor.config.define({
			exportWord: {
				endpoint: undefined,
				client: undefined,
				filename: undefined,
				title: undefined,
				creator: undefined,
				download: false,
				inlineStyles: undefined,
			} satisfies ExportWordConfig,
		});

		const config = readExportWordConfig(this.editor.config.get('exportWord'));
		const client = config.client ?? (config.endpoint ? new HttpWordExportClient(config.endpoint) : null);
		if (!client) throw new Error('ExportWord requires exportWord.endpoint or exportWord.client');
		this.editor.addCommand('exportWord', new ExportWordCommand(client, config));
	}
}

export function readExportWordConfig(raw: unknown): ExportWordConfig {
	const value = raw && typeof raw === 'object' ? (raw as ExportWordConfig) : {};
	return {
		endpoint: normalizeText(value.endpoint),
		client: isClientLike(value.client) ? value.client : undefined,
		filename: normalizeText(value.filename),
		title: normalizeText(value.title),
		creator: normalizeText(value.creator),
		download: value.download === true,
		inlineStyles: normalizeInlineStylesOptions(value.inlineStyles),
	};
}

function normalizeText(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const text = value.replace(/[\u0000-\u001f\u007f]/gu, '').trim();
	return text ? text : undefined;
}

function isClientLike(value: unknown): value is NonNullable<ExportWordConfig['client']> {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as ExportWordConfig['client'])?.exportWord === 'function'
	);
}
