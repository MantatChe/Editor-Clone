// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { HttpWordImportClient } from './importwordclient.js';
import ImportWordCommand from './importwordcommand.js';
import type { ImportWordConfig } from './types.js';

/** Registers the `importWord` command backed by a configurable import server. */
export default class ImportWord extends Plugin {
	static override readonly pluginName = 'ImportWord';

	override init(): void {
		this.editor.config.define({
			importWord: {
				endpoint: undefined,
				client: undefined,
				apply: true,
				styleMap: undefined,
				includeDefaultStyleMap: undefined,
				includeEmbeddedStyleMap: undefined,
				ignoreEmptyParagraphs: undefined,
			} satisfies ImportWordConfig,
		});

		const config = readImportWordConfig(this.editor.config.get('importWord'));
		const client = config.client ?? (config.endpoint ? new HttpWordImportClient(config.endpoint) : null);
		if (!client) throw new Error('ImportWord requires importWord.endpoint or importWord.client');
		this.editor.addCommand('importWord', new ImportWordCommand(client, config));
	}
}

export function readImportWordConfig(raw: unknown): ImportWordConfig {
	const value = raw && typeof raw === 'object' ? (raw as ImportWordConfig) : {};
	const styleMap = Array.isArray(value.styleMap)
		? value.styleMap.map(entry => (typeof entry === 'string' ? entry.trim() : '')).filter(Boolean)
		: undefined;
	return {
		endpoint: normalizeText(value.endpoint),
		client: isClientLike(value.client) ? value.client : undefined,
		apply: value.apply !== false,
		styleMap: styleMap && styleMap.length > 0 ? styleMap : undefined,
		includeDefaultStyleMap:
			typeof value.includeDefaultStyleMap === 'boolean' ? value.includeDefaultStyleMap : undefined,
		includeEmbeddedStyleMap:
			typeof value.includeEmbeddedStyleMap === 'boolean' ? value.includeEmbeddedStyleMap : undefined,
		ignoreEmptyParagraphs:
			typeof value.ignoreEmptyParagraphs === 'boolean' ? value.ignoreEmptyParagraphs : undefined,
	};
}

function normalizeText(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const text = value.replace(/[\u0001-\u001f\u007f]/gu, '').trim();
	return text ? text : undefined;
}

function isClientLike(value: unknown): value is NonNullable<ImportWordConfig['client']> {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as ImportWordConfig['client'])?.importWord === 'function'
	);
}
