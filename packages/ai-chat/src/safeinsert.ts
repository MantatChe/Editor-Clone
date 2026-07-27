// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { insertTextAtSelection } from '@editor-clone/typing';

export function insertAssistantTextAtSelection(editor: Editor, text: string): void {
	const normalized = normalizeResponseText(text);
	if (!normalized) return;
	if (!normalized.includes('\n')) {
		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, normalized, undefined, { plainInsert: true });
		});
		return;
	}
	editor.data.insertHtml(responseTextToSafeHtml(normalized));
}

export function responseTextToSafeHtml(text: string): string {
	const blocks = normalizeResponseText(text)
		.split(/\n+/u)
		.map(block => block.trim())
		.filter(Boolean);
	return blocks.map(block => `<p>${escapeHtml(block)}</p>`).join('');
}

function normalizeResponseText(text: string): string {
	return text.replace(/\r\n?/gu, '\n').trim();
}

function escapeHtml(text: string): string {
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}
