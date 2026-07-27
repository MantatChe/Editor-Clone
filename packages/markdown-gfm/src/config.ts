// SPDX-License-Identifier: MIT

/** Returns true when Markdown I/O is enabled in editor config. */
export function isMarkdownIoEnabled(config: unknown): boolean {
	if (config === true) return true;
	if (!config || typeof config !== 'object') return false;
	return (config as { enabled?: unknown }).enabled !== false;
}
