// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { priorities } from '@editor-clone/utils';
import ClipboardPipeline from '../clipboardpipeline.js';
import { prepareImportedHtml } from '../html/prepareimportedhtml.js';
import { readClipboardHtml } from '../html/htmlpasteutils.js';
import { detectMarkdownPlainText } from './detectmarkdownplaintext.js';
import { parseMarkdownPaste } from './parsemarkdownpaste.js';

/** Routes Markdown-shaped plain-text paste through marked and the HTML import pipeline. */
export default class PasteMarkdownEditing extends Plugin {
	static override readonly pluginName = 'PasteMarkdownEditing';
	static override readonly requires = [ClipboardPipeline];

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			clipboard: {
				pasteMarkdown: true,
			},
		});

		assertPasteMarkdownConfigCompatible(editor.config.get('clipboard'), editor.config.get('markdownIo'));

		const view = editor.editing.view;
		this.listenTo(
			view,
			'paste',
			(evt, ...args) => {
				if (!isPasteMarkdownEnabled(editor.config.get('clipboard'))) return;
				const event = args[0] as ClipboardEvent;
				if (readClipboardHtml(event)) return;

				const text = event.clipboardData?.getData('text/plain') ?? '';
				if (!text || !detectMarkdownPlainText(text)) return;

				event.preventDefault();
				evt.stop();
				const prepared = prepareImportedHtml(editor, parseMarkdownPaste(text));
				if (prepared) editor.data.insertHtml(prepared);
			},
			{ priority: priorities.high },
		);
	}
}

export function isPasteMarkdownEnabled(config: unknown): boolean {
	const clipboard = config as { pasteMarkdown?: unknown } | undefined;
	if (!clipboard || clipboard.pasteMarkdown === undefined) return false;
	return clipboard.pasteMarkdown !== false;
}

export function assertPasteMarkdownConfigCompatible(clipboard: unknown, markdownIo: unknown): void {
	if (!isPasteMarkdownEnabled(clipboard)) return;
	if (!isMarkdownIoEnabled(markdownIo)) return;
	throw new Error('PasteMarkdown cannot be enabled together with Markdown I/O (P8-S04).');
}

function isMarkdownIoEnabled(config: unknown): boolean {
	if (config === true) return true;
	if (!config || typeof config !== 'object') return false;
	return (config as { enabled?: unknown }).enabled === true;
}
