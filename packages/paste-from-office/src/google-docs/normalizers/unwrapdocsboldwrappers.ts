// SPDX-License-Identifier: MIT

function isDocsBoldWrapper(element: Element): boolean {
	if (element.tagName.toLowerCase() !== 'b') return false;
	const style = element.getAttribute('style') ?? '';
	const id = element.getAttribute('id') ?? '';
	return /font-weight\s*:\s*normal/i.test(style) || /^docs-internal-guid-/i.test(id);
}

function unwrapElement(element: Element): void {
	const parent = element.parentNode;
	if (!parent) return;
	while (element.firstChild) {
		parent.insertBefore(element.firstChild, element);
	}
	parent.removeChild(element);
}

/** Unwraps Google Docs fake-bold wrapper elements around pasted content. */
export function unwrapDocsBoldWrappers(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;

	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const bold of [...body.querySelectorAll('b')]) {
		if (isDocsBoldWrapper(bold)) unwrapElement(bold);
	}

	return body.innerHTML;
}
