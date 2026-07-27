// SPDX-License-Identifier: MIT

import type { InlineStylesOptions, InlineStyleSheetInput } from './types.js';

export type InlineStylesConfigInput =
	| InlineStylesOptions
	| InlineStyleSheetInput
	| readonly InlineStyleSheetInput[]
	| false
	| undefined;

export function normalizeInlineStylesOptions(input: InlineStylesConfigInput): InlineStylesOptions | false | undefined {
	if (input === undefined) return undefined;
	if (input === false) return false;
	if (typeof input === 'string') return { styleSheets: input };
	if (Array.isArray(input)) return { styleSheets: input };
	if (isStyleSheet(input)) return { styleSheets: input };
	const options = input as InlineStylesOptions;
	return {
		styleSheets: options.styleSheets,
		includeDocumentStyleElements: normalizeBoolean(options.includeDocumentStyleElements),
		removeStyleElements: normalizeBoolean(options.removeStyleElements),
		preserveExistingInlineStyles: normalizeBoolean(options.preserveExistingInlineStyles),
		inlineConditionalRules: normalizeBoolean(options.inlineConditionalRules),
	};
}

function isStyleSheet(value: object): value is Exclude<InlineStyleSheetInput, string> {
	return typeof (value as InlineStyleSheetInput & { readonly css?: unknown }).css === 'string';
}

function normalizeBoolean(value: unknown): boolean | undefined {
	return typeof value === 'boolean' ? value : undefined;
}
