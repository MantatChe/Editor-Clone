// SPDX-License-Identifier: MIT

/** Returns true when plain source editing is enabled in editor config. */
export function isSourceEditingEnabled(config: unknown): boolean {
	if (config === true) return true;
	if (!config || typeof config !== 'object') return false;
	return (config as { enabled?: unknown }).enabled !== false;
}

/** Returns the configured plain source editing toolbar label. */
export function getSourceEditingLabel(config: unknown, fallback = 'Source editing'): string {
	if (!config || typeof config !== 'object') return fallback;
	const label = (config as { label?: unknown }).label;
	return typeof label === 'string' && label.trim() ? label.trim() : fallback;
}

/** Returns whether the plain source editing toolbar button should show text. */
export function getSourceEditingWithText(config: unknown, fallback = false): boolean {
	if (!config || typeof config !== 'object') return fallback;
	const withText = (config as { withText?: unknown }).withText;
	return typeof withText === 'boolean' ? withText : fallback;
}

/**
 * Returns whether source committed on exit should remain the public data value
 * until the visual model changes.
 */
export function getSourceEditingPreserveInvalidHtml(config: unknown, fallback = false): boolean {
	if (!config || typeof config !== 'object') return fallback;
	const preserveInvalidHtml = (config as { preserveInvalidHtml?: unknown }).preserveInvalidHtml;
	return typeof preserveInvalidHtml === 'boolean' ? preserveInvalidHtml : fallback;
}

export type SourceEditingStartupMode = 'wysiwyg' | 'source';

/** Returns normalized custom element names that should behave as void tags. */
export function getSourceEditingCustomVoidElements(config: unknown): readonly string[] {
	if (!config || typeof config !== 'object') return [];
	const raw = (config as { customVoidElements?: unknown }).customVoidElements;
	if (!Array.isArray(raw)) return [];
	const names = new Set<string>();
	for (const value of raw) {
		if (typeof value !== 'string') continue;
		const name = value.trim().toLowerCase();
		if (!/^[a-z][\w:-]*$/u.test(name)) continue;
		names.add(name);
	}
	return [...names];
}

/** Returns whether plain source editing should open immediately after startup. */
export function getSourceEditingStartupMode(config: unknown, fallback: SourceEditingStartupMode = 'wysiwyg'): SourceEditingStartupMode {
	if (!config || typeof config !== 'object') return fallback;
	const startupMode = (config as { startupMode?: unknown }).startupMode;
	return startupMode === 'source' || startupMode === 'wysiwyg' ? startupMode : fallback;
}

/** Returns true when enhanced source editing is enabled in editor config. */
export function isEnhancedSourceEditingEnabled(config: unknown): boolean {
	if (config === true) return true;
	if (!config || typeof config !== 'object') return false;
	return (config as { enabled?: unknown }).enabled === true;
}

/** Rejects incompatible P8-S05 / P8-S06 configuration. */
export function assertSourceEditingConfigCompatible(sourceEditing: unknown, enhancedSourceEditing: unknown): void {
	if (!isSourceEditingEnabled(sourceEditing)) return;
	if (!isEnhancedSourceEditingEnabled(enhancedSourceEditing)) return;
	throw new Error('SourceEditing cannot be enabled together with Enhanced Source Editing (P8-S06).');
}
