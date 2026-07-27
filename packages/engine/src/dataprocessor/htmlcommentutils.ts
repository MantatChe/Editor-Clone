// SPDX-License-Identifier: MIT

/** View/data placeholder attribute carrying an encoded HTML comment body. */
export const HTML_COMMENT_PLACEHOLDER_ATTR = 'data-editor-clone-html-comment';

/** Empty data-view element name serialized back to `<!-- … -->`. */
export const HTML_COMMENT_VIEW = 'editor-html-comment';

/** Attribute storing the comment body on {@link HTML_COMMENT_VIEW}. */
export const HTML_COMMENT_DATA_ATTR = 'data-comment';

const HTML_COMMENT_PATTERN = /<!--([\s\S]*?)-->/g;

/** Returns true for IE conditional comment bodies that P8-S03 strips by default. */
export function isConditionalHtmlComment(body: string): boolean {
	const trimmed = body.trim();
	return trimmed.startsWith('[if ') || trimmed.startsWith('[if>') || trimmed.startsWith('<![endif]');
}

/** Replaces plain HTML comments with span placeholders DOMParser can retain. */
export function encodeHtmlComments(html: string): string {
	return html.replace(HTML_COMMENT_PATTERN, (_match, body: string) => {
		if (isConditionalHtmlComment(body)) return '';
		const encoded = encodeURIComponent(body);
		return `<span ${HTML_COMMENT_PLACEHOLDER_ATTR}="${encoded}"></span>`;
	});
}

/** Decodes a placeholder attribute back to the original comment body. */
export function decodeHtmlCommentAttribute(value: string): string {
	return decodeURIComponent(value);
}

/** Formats a comment body as an HTML comment node. */
export function formatHtmlComment(comment: string): string {
	return `<!--${comment}-->`;
}
