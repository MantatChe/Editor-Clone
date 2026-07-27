// SPDX-License-Identifier: MIT

import { parseMarkdownToHtml } from '../parsemarkdowntohtml.js';

/** Public compatibility wrapper for converting Markdown input into HTML. */
export default class MarkdownToHtml {
	parse(markdown: string): string {
		return parseMarkdownToHtml(markdown);
	}

	toHtml(markdown: string): string {
		return this.parse(markdown);
	}

	convert(markdown: string): string {
		return this.parse(markdown);
	}
}

export { MarkdownToHtml };
