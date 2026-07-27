// SPDX-License-Identifier: MIT

import type { FullPageSnapshot } from './fullpagesnapshot.js';

function formatAttributes(attributes: string): string {
	return attributes ? ` ${attributes}` : '';
}

/** Reassembles a full-page HTML document from preserved head metadata and body HTML. */
export function serializeFullPageHtml(snapshot: FullPageSnapshot, bodyHtml: string): string {
	if (!snapshot.isFullPage) {
		return bodyHtml;
	}

	const doctype = snapshot.doctype ? `${snapshot.doctype}` : '';
	const htmlOpen = `<html${formatAttributes(snapshot.htmlAttributes)}>`;
	const head = `<head>${snapshot.headHtml}</head>`;
	const bodyOpen = `<body${formatAttributes(snapshot.bodyAttributes)}>`;
	const bodyClose = '</body>';
	const htmlClose = '</html>';

	return `${doctype}${htmlOpen}${head}${bodyOpen}${bodyHtml}${bodyClose}${htmlClose}`;
}
