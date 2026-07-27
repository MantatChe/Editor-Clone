// SPDX-License-Identifier: MIT

/** Removes empty MSO wrapper span elements that carry no semantic content. */
export function flattenMsoSpans(html: string): string {
	if (typeof DOMParser === 'undefined') return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const span of [...body.querySelectorAll('span')]) {
		const style = span.getAttribute('style') ?? '';
		const cls = span.getAttribute('class') ?? '';
		if (!/mso-/i.test(style) && !/^Mso/i.test(cls)) continue;
		if (span.childElementCount === 0 && (span.textContent ?? '').length === 0) {
			span.remove();
		}
	}
	return body.innerHTML;
}
