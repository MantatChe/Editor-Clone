// SPDX-License-Identifier: MIT

export interface HtmlSourceValidationResult {
	readonly valid: boolean;
	readonly message?: string;
}

/** Basic HTML source validation for enhanced source editing apply. */
export function validateHtmlSource(html: string): HtmlSourceValidationResult {
	const trimmed = html.trim();
	if (!trimmed) {
		return { valid: false, message: 'Source cannot be empty.' };
	}
	if (/<script\b/i.test(trimmed)) {
		return { valid: false, message: 'Script tags are not allowed in source editing.' };
	}
	if (typeof globalThis.DOMParser !== 'function') {
		return { valid: true };
	}

	const doc = new globalThis.DOMParser().parseFromString(trimmed, 'text/html');
	const parserError = doc.querySelector('parsererror');
	if (parserError) {
		return { valid: false, message: 'Invalid HTML source.' };
	}
	return { valid: true };
}
