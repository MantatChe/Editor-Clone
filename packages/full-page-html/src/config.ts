// SPDX-License-Identifier: MIT

/** Returns true when full-page HTML I/O is enabled in editor config. */
export function isFullPageHtmlEnabled(config: unknown): boolean {
	if (config === true) return true;
	if (!config || typeof config !== 'object') return false;
	return (config as { enabled?: unknown }).enabled === true;
}
