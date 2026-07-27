// SPDX-License-Identifier: MIT

const IMG_TAG = /<img\b[^>]*>/gi;
const LOCAL_FILE_SRC =
	/\bsrc\s*=\s*(?:"\s*(?:file|filesystem):[^"]*"|'\s*(?:file|filesystem):[^']*'|\s*(?:file|filesystem):[^\s>]+)/i;
const UNAVAILABLE_LOCAL_FILE_IMAGE_PLACEHOLDER =
	'<span data-editor-local-image-unavailable="true">Image cannot be pasted from this local file reference.</span>';

/**
 * Replaces Office "paste as image" references that point to a user's local filesystem.
 *
 * Those `file://` and `filesystem:` URLs cannot be fetched by the browser/editor after paste. Leaving them as image
 * sources creates broken images and may leak local paths in serialized data, so keep an explicit in-document placeholder
 * instead of preserving the unreachable image tag.
 */
export function replaceUnavailableLocalFileImages(html: string): string {
	return html.replace(IMG_TAG, tag => (LOCAL_FILE_SRC.test(tag) ? UNAVAILABLE_LOCAL_FILE_IMAGE_PLACEHOLDER : tag));
}

