// SPDX-License-Identifier: MIT

/** Preserved full-page envelope outside the editable body pipeline. */
export interface FullPageSnapshot {
	readonly isFullPage: boolean;
	readonly doctype: string | null;
	readonly htmlAttributes: string;
	readonly headHtml: string;
	readonly bodyAttributes: string;
}

export const EMPTY_FULL_PAGE_SNAPSHOT: FullPageSnapshot = Object.freeze({
	isFullPage: false,
	doctype: null,
	htmlAttributes: '',
	headHtml: '',
	bodyAttributes: '',
});
