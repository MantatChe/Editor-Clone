// SPDX-License-Identifier: MIT

import { marked } from 'marked';
import { normalizeMarkdownTaskListsHtml } from './normalizemarkdowntasklistshtml.js';

marked.setOptions({
	gfm: true,
	breaks: false,
});

/** Parses Markdown clipboard text into HTML for the P7-S01 import pipeline. */
export function parseMarkdownPaste(markdown: string): string {
	const normalized = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
	const html = marked.parse(normalized, { async: false }) as string;
	return normalizeMarkdownTaskListsHtml(html.trim());
}
