// SPDX-License-Identifier: MIT

const MARKDOWN_PLAIN_TEXT_SIGNATURES = [
	/^#{1,6}\s+/m,
	/^```/m,
	/^\s*[-*+]\s+/m,
	/^\s*\d+\.\s+/m,
	/^\s*- \[[ xX]\]\s+/m,
	/\*\*[^*\n]+\*\*/m,
	/(?:^|\s)_[^_\n]+_/m,
] as const;

/** Returns true when plain-text clipboard content looks like Markdown. */
export function detectMarkdownPlainText(text: string): boolean {
	const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
	if (!normalized) return false;
	return MARKDOWN_PLAIN_TEXT_SIGNATURES.some(pattern => pattern.test(normalized));
}
