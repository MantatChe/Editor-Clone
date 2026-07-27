// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { dataprocessor } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	registerHtmlCommentDataDowncast,
	registerHtmlCommentEditingDowncast,
	registerHtmlCommentUpcast,
} from './commentconversion.js';
import { HTML_COMMENT_ATTRIBUTE, HTML_COMMENT_MODEL } from './constants.js';

/** Registers htmlComment schema, conversion, and HtmlDataProcessor comment preservation. */
export default class HtmlCommentEditing extends Plugin {
	static override readonly pluginName = 'HtmlCommentEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		this._enableCommentPreservation();

		editor.model.schema.register(HTML_COMMENT_MODEL, {
			inheritAllFrom: '$inlineObject',
			allowAttributes: HTML_COMMENT_ATTRIBUTE,
		});

		registerHtmlCommentUpcast(editor);
		registerHtmlCommentDataDowncast(editor.conversion.dataDowncast);
		registerHtmlCommentEditingDowncast(editor.conversion.editingDowncast);
	}

	override afterInit(): void {
		this._enableCommentPreservation();
	}

	private _enableCommentPreservation(): void {
		const processor = resolveHtmlDataProcessor(this.editor.data.processor);
		processor?.enableCommentPreservation(true);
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
