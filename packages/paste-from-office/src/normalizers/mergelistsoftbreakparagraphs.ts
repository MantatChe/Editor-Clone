// SPDX-License-Identifier: MIT

/** Merges indented Office/Docs continuation paragraphs into the previous list item as soft breaks. */
export function mergeListSoftBreakParagraphs(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;

	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const paragraph of [...body.querySelectorAll('p')]) {
		if (!isTopLevelElement(paragraph, body)) continue;
		if (!isSoftBreakContinuationParagraph(paragraph)) continue;
		const list = previousElementSibling(paragraph);
		if (!list || !isListElement(list)) continue;
		const listItem = deepestLastListItem(list);
		if (!listItem) continue;

		listItem.append(doc.createElement('br'));
		while (paragraph.firstChild) {
			listItem.append(paragraph.firstChild);
		}
		paragraph.remove();
	}

	return body.innerHTML;
}

function isTopLevelElement(element: Element, body: HTMLElement): boolean {
	return element.parentElement === body;
}

function previousElementSibling(element: Element): Element | null {
	let sibling = element.previousSibling;
	while (sibling) {
		if (sibling.nodeType === Node.ELEMENT_NODE) return sibling as Element;
		if (sibling.textContent?.trim()) return null;
		sibling = sibling.previousSibling;
	}
	return null;
}

function isListElement(element: Element): boolean {
	return element.tagName.toLowerCase() === 'ul' || element.tagName.toLowerCase() === 'ol';
}

function deepestLastListItem(list: Element): HTMLElement | null {
	const directItems = [...list.children].filter(child => child.tagName.toLowerCase() === 'li') as HTMLElement[];
	let item = directItems.at(-1) ?? null;
	while (item) {
		const nestedLists = [...item.children].filter(isListElement);
		const nestedList = nestedLists.at(-1);
		if (!nestedList || nestedList.nextElementSibling) return item;
		const nestedItem = deepestLastListItem(nestedList);
		if (!nestedItem) return item;
		item = nestedItem;
	}
	return null;
}

function isSoftBreakContinuationParagraph(paragraph: HTMLElement): boolean {
	if (!paragraph.textContent?.trim() && !paragraph.childElementCount) return false;
	const style = paragraph.getAttribute('style') ?? '';
	const className = paragraph.getAttribute('class') ?? '';
	if (paragraph.hasAttribute('data-editor-soft-break-continuation')) return true;
	if (/(?:^|;)\s*(?:margin-left|padding-left|text-indent)\s*:/i.test(style)) return true;
	return /\b(?:MsoListParagraph|ListParagraph|docs-list-continuation)\b/i.test(className);
}
