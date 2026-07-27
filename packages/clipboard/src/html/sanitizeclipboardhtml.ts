// SPDX-License-Identifier: MIT

import DOMPurify, { type Config as DomPurifyConfig } from 'dompurify';
import { dataprocessor } from '@editor-clone/engine';
import { HTML_PASTE_ALLOWED_ATTR, HTML_PASTE_ALLOWED_TAGS } from './htmlpasteallowlist.js';

const WRAPPER_ATTR = 'data-editor-clone-wrapper';

let purifyConfig: DomPurifyConfig | null = null;

/** Additional trusted names layered onto the default clipboard allow-list. */
export interface ClipboardHtmlSanitizerOptions {
	readonly additionalTags?: readonly string[];
	readonly additionalAttributes?: readonly string[];
}

/** Sanitize clipboard HTML before the data pipeline upcasts it. */
export function sanitizeClipboardHtml(
	html: string,
	maxBytes?: number,
	options: ClipboardHtmlSanitizerOptions = {},
): string {
	const max =
		Number.isSafeInteger(maxBytes) && (maxBytes as number) > 0
			? (maxBytes as number)
			: dataprocessor.DEFAULT_DATA_INPUT_LIMITS.maxInputBytes;
	dataprocessor.assertStringSizeWithinLimit(html, max, {
		kind: 'clipboard-html',
		errorId: 'clipboard:html-too-large',
	});

	if (!html) return '';

	const purify =
		typeof globalThis.window === 'undefined'
			? (DOMPurify as unknown as { sanitize: (dirty: string, cfg?: DomPurifyConfig) => string })
			: DOMPurify(globalThis.window);

	if (!purifyConfig) {
		purifyConfig = {
			ALLOWED_TAGS: [...HTML_PASTE_ALLOWED_TAGS],
			ALLOWED_ATTR: [...HTML_PASTE_ALLOWED_ATTR],
			ALLOW_DATA_ATTR: false,
			RETURN_DOM_FRAGMENT: false,
			ADD_ATTR: [WRAPPER_ATTR],
		};
	}

	const wrapped = `<div ${WRAPPER_ATTR}="true">${html}</div>`;
	const config =
		options.additionalTags?.length || options.additionalAttributes?.length
			? {
					...purifyConfig,
					ADD_TAGS: [...(options.additionalTags ?? [])],
					ADD_ATTR: [...(options.additionalAttributes ?? []), WRAPPER_ATTR],
				}
			: purifyConfig;
	const sanitized = String(purify.sanitize(wrapped, config));
	const match = sanitized.match(new RegExp(`<div[^>]*${WRAPPER_ATTR}="true"[^>]*>([\\s\\S]*)</div>`, 'i'));
	return match?.[1]?.trim() ?? sanitized.trim();
}
