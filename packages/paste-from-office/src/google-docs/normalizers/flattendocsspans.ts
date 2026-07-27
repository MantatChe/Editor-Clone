// SPDX-License-Identifier: MIT

function isRedundantDocsSpan(span: Element): boolean {
	if (span.tagName.toLowerCase() !== 'span') return false;
	if (span.attributes.length > 0) {
		const style = span.getAttribute('style') ?? '';
		if (style.trim()) return false;
		if (span.hasAttribute('class') || span.hasAttribute('id')) return false;
	}
	return span.childElementCount === 0;
}

function unwrapElement(element: Element): void {
	const parent = element.parentNode;
	if (!parent) return;
	while (element.firstChild) {
		parent.insertBefore(element.firstChild, element);
	}
	parent.removeChild(element);
}

/** Removes redundant single-text span wrappers common in Google Docs exports. */
export function flattenDocsSpans(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;

	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	let changed = true;
	while (changed) {
		changed = false;
		for (const span of [...body.querySelectorAll('span')]) {
			if (!isRedundantDocsSpan(span)) continue;
			unwrapElement(span);
			changed = true;
		}
	}

	return body.innerHTML;
}
