// SPDX-License-Identifier: MIT

import { dataprocessor, type view } from '@editor-clone/engine';

/** Serializes a view element subtree to an HTML outerHTML string. */
export function serializeViewElementOuterHtml(element: view.ViewElement): string {
	const writer = new dataprocessor.HtmlWriter();
	const parts: string[] = [];
	writer.writeElement(element, parts);
	return parts.join('');
}
