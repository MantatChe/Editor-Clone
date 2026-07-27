// SPDX-License-Identifier: MIT

export interface InlineStyleSheet {
	readonly css: string;
	readonly id?: string;
}

export type InlineStyleSheetInput = string | InlineStyleSheet;

export interface InlineStylesOptions {
	/** Additional CSS to inline after any `<style>` elements found in the HTML. */
	readonly styleSheets?: InlineStyleSheetInput | readonly InlineStyleSheetInput[];
	/** Read stylesheet text from `<style>` elements before optionally removing those elements. Defaults to true. */
	readonly includeDocumentStyleElements?: boolean;
	/** Remove `<style>` elements after their CSS has been inlined. Defaults to true. */
	readonly removeStyleElements?: boolean;
	/** Keep existing inline style declarations unless a stylesheet rule wins the cascade. Defaults to true. */
	readonly preserveExistingInlineStyles?: boolean;
	/** Keep otherwise unsupported nested at-rules such as `@media` by flattening their inner rules. Defaults to false. */
	readonly inlineConditionalRules?: boolean;
}

export interface ParsedInlineStyleDeclaration {
	readonly property: string;
	readonly value: string;
	readonly important: boolean;
}

export interface ParsedInlineStyleRule {
	readonly selector: string;
	readonly declarations: readonly ParsedInlineStyleDeclaration[];
	readonly order: number;
}
