// SPDX-License-Identifier: MIT

export interface CodeBlockCopyFormattingOptions {
	readonly title?: string;
	readonly includeTitle?: boolean;
}

const MAX_CODE_BLOCK_TITLE_LENGTH = 160;

/** Normalizes author-facing code block titles before model/data storage. */
export function normalizeCodeBlockTitle(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (!normalized) return null;
	return normalized.slice(0, MAX_CODE_BLOCK_TITLE_LENGTH);
}

/** Converts model/data truthy values into the canonical line-number flag. */
export function normalizeCodeBlockLineNumbers(value: unknown): boolean {
	if (value === true) return true;
	if (typeof value !== 'string') return false;
	return /^(?:true|1|yes)$/i.test(value.trim());
}

/** Counts visual code lines while preserving a trailing blank line as a line number. */
export function countCodeLines(text: string): number {
	if (text.length === 0) return 1;
	return text.split('\n').length;
}

/** Formats text copied by the per-block copy button. */
export function formatCodeBlockCopyText(code: string, options: CodeBlockCopyFormattingOptions = {}): string {
	const title = normalizeCodeBlockTitle(options.title);
	if (!options.includeTitle || !title) return code;
	return code.length > 0 ? `${title}\n${code}` : title;
}
