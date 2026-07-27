// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { dataprocessor } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { HTML_CONTENT_ATTRIBUTE, HTML_EMBED_COMMAND, HTML_EMBED_MODEL } from './constants.js';
import {
	registerHtmlEmbedDataDowncast,
	registerHtmlEmbedEditingDowncast,
	registerHtmlEmbedUpcast,
} from './embedconversion.js';
import InsertHtmlEmbedCommand from './inserthtmlembedcommand.js';

/** Registers HTML embed schema, conversion, and insert command. */
export default class HtmlEmbedEditing extends Plugin {
	static override readonly pluginName = 'HtmlEmbedEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		resolveHtmlDataProcessor(editor.data.processor)?.allowStyleElements(true);
		editor.model.schema.register(HTML_EMBED_MODEL, {
			inheritAllFrom: '$blockObject',
			allowAttributes: HTML_CONTENT_ATTRIBUTE,
		});

		registerHtmlEmbedUpcast(editor);
		registerHtmlEmbedDataDowncast(editor.conversion.dataDowncast);
		registerHtmlEmbedEditingDowncast(editor.conversion.editingDowncast);

		editor.addCommand(HTML_EMBED_COMMAND, new InsertHtmlEmbedCommand());
	}
}

function resolveHtmlDataProcessor(
	processor: dataprocessor.DataProcessor,
	seen: WeakSet<object> = new WeakSet(),
): dataprocessor.HtmlDataProcessor | null {
	if (processor instanceof dataprocessor.HtmlDataProcessor) return processor;
	if (!processor || typeof processor !== 'object' || seen.has(processor)) return null;
	seen.add(processor);

	const wrapped = processor as { readonly htmlProcessor?: unknown; readonly innerProcessor?: unknown };
	for (const candidate of [wrapped.htmlProcessor, wrapped.innerProcessor]) {
		if (isDataProcessor(candidate)) {
			const resolved = resolveHtmlDataProcessor(candidate, seen);
			if (resolved) return resolved;
		}
	}
	return null;
}

function isDataProcessor(value: unknown): value is dataprocessor.DataProcessor {
	return (
		!!value &&
		typeof value === 'object' &&
		typeof (value as { toView?: unknown }).toView === 'function' &&
		typeof (value as { toData?: unknown }).toData === 'function'
	);
}
