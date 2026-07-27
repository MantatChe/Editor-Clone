// SPDX-License-Identifier: MIT

/**
 * Google Docs can put the actual list item text inside direct `<p>` wrappers
 * under `<li>`. In the clean-room list data output those wrappers become a
 * visible extra line inside the bullet, so unwrap them while keeping the inline
 * content and separating multiple paragraphs with soft breaks.
 */
export function unwrapDocsListItemParagraphs(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;

	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const listItem of [...body.querySelectorAll('li')]) {
		unwrapDirectParagraphChildren(listItem, doc);
	}

	return body.innerHTML;
}

function unwrapDirectParagraphChildren(listItem: HTMLLIElement, doc: Document): void {
	let unwrappedParagraphs = 0;

	for (const child of [...listItem.childNodes]) {
		if (!isElementNamed(child, 'p')) continue;
		if (shouldPreserveParagraphWrapper(child as HTMLElement)) continue;

		if (unwrappedParagraphs > 0 && paragraphHasContent(child as HTMLElement)) {
			listItem.insertBefore(doc.createElement('br'), child);
		}

		while (child.firstChild) {
			listItem.insertBefore(child.firstChild, child);
		}
		listItem.removeChild(child);
		unwrappedParagraphs += 1;
	}
}

function shouldPreserveParagraphWrapper(paragraph: HTMLElement): boolean {
	return hasLineHeightSpacing(paragraph.getAttribute('style') ?? '');
}

function hasLineHeightSpacing(style: string): boolean {
	for (const declaration of style.split(';')) {
		const separator = declaration.indexOf(':');
		if (separator <= 0) continue;
		if (declaration.slice(0, separator).trim().toLowerCase() === 'line-height') return true;
	}
	return false;
}

function isElementNamed(node: Node, name: string): boolean {
	return node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName.toLowerCase() === name;
}

function paragraphHasContent(paragraph: HTMLElement): boolean {
	return Array.from(paragraph.childNodes).some(node => {
		if (node.nodeType === Node.TEXT_NODE) return Boolean(node.textContent);
		return true;
	});
}
