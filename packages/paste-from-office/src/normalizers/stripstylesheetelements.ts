// SPDX-License-Identifier: MIT

/** Removes stylesheet and clipboard metadata elements pasted as visible Office/Excel Web clipboard noise. */
export function stripStylesheetElements(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;
	for (const element of [...body.querySelectorAll('style,meta,link,title')]) {
		element.remove();
	}
	return body.innerHTML;
}
