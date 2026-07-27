// SPDX-License-Identifier: MIT

import { dataprocessor } from '@editor-clone/engine';
import { sanitizeClipboardHtml } from './sanitizeclipboardhtml.js';

export function readClipboardHtml(event: ClipboardEvent): string | null {
	const html = event.clipboardData?.getData('text/html')?.trim() ?? '';
	return html ? html : null;
}

export function prepareClipboardHtmlForInsert(html: string, maxBytes?: number): string {
	return sanitizeClipboardHtml(html, maxBytes);
}

export function readClipboardHtmlLimit(config: unknown): number | undefined {
	const clipboard = config as { maxHtmlBytes?: unknown } | undefined;
	const maxHtmlBytes = clipboard?.maxHtmlBytes;
	return Number.isSafeInteger(maxHtmlBytes) && (maxHtmlBytes as number) > 0
		? (maxHtmlBytes as number)
		: dataprocessor.DEFAULT_DATA_INPUT_LIMITS.maxInputBytes;
}
