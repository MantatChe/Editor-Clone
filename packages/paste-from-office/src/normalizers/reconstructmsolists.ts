// SPDX-License-Identifier: MIT

function isMsoListParagraph(element: Element): boolean {
	if (element.tagName.toLowerCase() !== 'p') return false;
	const style = element.getAttribute('style') ?? '';
	const cls = element.getAttribute('class') ?? '';
	if (/mso-list\s*:\s*none\b/i.test(style)) return false;
	return /mso-list\s*:/i.test(style) || (/MsoListParagraph/i.test(cls) && findMsoListMarker(element) !== null);
}

function extractListItemText(paragraph: Element): string {
	const clone = paragraph.cloneNode(true) as Element;
	for (const span of clone.querySelectorAll('span')) {
		const style = span.getAttribute('style') ?? '';
		if (/mso-list\s*:\s*Ignore/i.test(style)) span.remove();
	}
	return (
		clone.textContent
			?.replace(/\u00a0/g, ' ')
			.replace(/\s+/g, ' ')
			.trim() ?? ''
	);
}

/**
 * Like extractListItemText but preserves inline formatting (bold, italic, links, etc.)
 * by returning the cleaned HTML instead of plain text.
 */
function extractListItemHtml(paragraph: Element): string {
	const clone = paragraph.cloneNode(true) as Element;
	for (const span of clone.querySelectorAll('span')) {
		const style = span.getAttribute('style') ?? '';
		if (/mso-list\s*:\s*Ignore/i.test(style)) span.remove();
	}
	// Return innerHTML to preserve child elements (bold, italic, links, etc.)
	return clone.innerHTML.replace(/\u00a0/g, ' ').trim();
}

function detectListTag(paragraphs: Element[]): 'ol' | 'ul' {
	for (const paragraph of paragraphs) {
		const presentation = detectListPresentationForParagraph(paragraph);
		if (presentation) return presentation.tag;
	}
	return 'ol';
}

function findMsoListMarker(paragraph: Element): Element | null {
	return paragraph.querySelector('span[style*="mso-list:Ignore" i], span[style*="mso-list:ignore"]');
}

function getMarkerText(marker: Element | null): string {
	return marker?.textContent?.replace(/\u00a0/g, ' ').trim() ?? '';
}

function markerStyleText(marker: Element | null): string {
	if (!marker) return '';
	return [marker, ...marker.querySelectorAll('[style]')]
		.map(element => element.getAttribute('style') ?? '')
		.join(';');
}

function detectWingdingsMarkerPresentation(
	marker: Element | null,
	text: string,
): { tag: 'ul'; style: string | null } | null {
	if (!/font-family\s*:[^;]*Wingdings/i.test(markerStyleText(marker))) return null;
	const glyph = text.replace(/\s+/g, '')[0] ?? '';
	if (/^n$/i.test(glyph)) return { tag: 'ul', style: 'square' };
	if (/^[l\u2022]$/i.test(glyph)) return { tag: 'ul', style: null };
	if (/^[o\u25E6]$/i.test(glyph)) return { tag: 'ul', style: 'circle' };
	return null;
}

function extractOrderedMarkerNumber(paragraph: Element): number | null {
	const marker = getMarkerText(findMsoListMarker(paragraph));
	const match = /^(\d+)[.)]/.exec(marker);
	if (!match) return null;
	const start = Number.parseInt(match[1]!, 10);
	return Number.isSafeInteger(start) && start > 0 ? start : null;
}

function extractLevel(paragraph: Element): number {
	const style = paragraph.getAttribute('style') ?? '';
	const match = /mso-list\s*:[^;]*level(\d+)/i.exec(style);
	return match ? Math.max(1, Number.parseInt(match[1]!, 10)) : 1;
}

function detectListTagForParagraph(paragraph: Element): 'ol' | 'ul' {
	return detectListPresentationForParagraph(paragraph)?.tag ?? 'ul';
}

function listPresentationSignature(paragraph: Element): string {
	const presentation = detectListPresentationForParagraph(paragraph);
	return `${presentation?.tag ?? detectListTagForParagraph(paragraph)}:${presentation?.style ?? ''}`;
}

function listIdentity(paragraph: Element): string {
	const style = paragraph.getAttribute('style') ?? '';
	const match = /mso-list\s*:\s*([^\s;]+)[^;]*?(?:\s+(lfo\d+))?(?:\s*;|$)/i.exec(style);
	return match ? `${match[1] ?? ''}:${match[2] ?? ''}` : '';
}

function startsNewRootListGroup(
	paragraph: Element,
	rootLevel: number,
	rootSignature: string,
	rootIdentity: string,
): boolean {
	const level = extractLevel(paragraph);
	if (level > rootLevel) return false;
	const identity = listIdentity(paragraph);
	if (rootIdentity && identity && identity !== rootIdentity) return true;
	return listPresentationSignature(paragraph) !== rootSignature;
}

function detectListPresentationForParagraph(paragraph: Element): { tag: 'ol' | 'ul'; style: string | null } | null {
	const markerElement = findMsoListMarker(paragraph);
	const marker = getMarkerText(markerElement);
	const wingdings = detectWingdingsMarkerPresentation(markerElement, marker);
	if (wingdings) return wingdings;
	if (/^\d+[.)]/.test(marker)) return { tag: 'ol', style: null };
	if (/^[ivxlcdm]+[.)]/.test(marker)) return { tag: 'ol', style: 'lower-roman' };
	if (/^[IVXLCDM]+[.)]/.test(marker)) return { tag: 'ol', style: 'upper-roman' };
	if (/^[a-z][.)]/.test(marker)) return { tag: 'ol', style: 'lower-latin' };
	if (/^[A-Z][.)]/.test(marker)) return { tag: 'ol', style: 'upper-latin' };
	if (/^◦/.test(marker)) return { tag: 'ul', style: 'circle' };
	if (/^▪/.test(marker)) return { tag: 'ul', style: 'square' };
	if (/^[•·-]/.test(marker)) return { tag: 'ul', style: null };
	return null;
}

function applyListStyle(list: HTMLElement, style: string | null): void {
	if (style) list.setAttribute('style', `list-style-type: ${style}`);
}

function buildListFromParagraphs(document: Document, paragraphs: Element[]): HTMLElement {
	const rootTag = detectListTag(paragraphs);
	const root = document.createElement(rootTag);
	applyListStyle(root, detectListPresentationForParagraph(paragraphs[0]!)?.style ?? null);
	if (rootTag === 'ol') {
		const start = extractOrderedMarkerNumber(paragraphs[0]!);
		if (start && start > 1) root.setAttribute('start', String(start));
	}
	const stack: HTMLElement[] = [root];
	let currentLevel = 1;

	for (const paragraph of paragraphs) {
		const itemHtml = extractListItemHtml(paragraph);
		if (!itemHtml) continue;

		const level = extractLevel(paragraph);

		while (level > currentLevel) {
			const nestedPresentation = detectListPresentationForParagraph(paragraph);
			const nestedTag = nestedPresentation?.tag ?? detectListTagForParagraph(paragraph);
			const nestedList = document.createElement(nestedTag);
			applyListStyle(nestedList, nestedPresentation?.style ?? null);
			const lastItem = stack[stack.length - 1]!.lastElementChild;
			if (lastItem && lastItem.tagName.toLowerCase() === 'li') {
				lastItem.appendChild(nestedList);
			} else {
				const wrapperItem = document.createElement('li');
				stack[stack.length - 1]!.appendChild(wrapperItem);
				wrapperItem.appendChild(nestedList);
			}
			stack.push(nestedList);
			currentLevel++;
		}

		while (level < currentLevel && stack.length > 1) {
			stack.pop();
			currentLevel--;
		}

		const item = document.createElement('li');
		item.innerHTML = extractListItemHtml(paragraph);
		stack[stack.length - 1]!.appendChild(item);
	}

	return root;
}

function isEmptyParagraphSpacer(element: Element): boolean {
	if (element.tagName.toLowerCase() !== 'p') return false;
	const text = (element.textContent ?? '').replace(/\u00a0/g, ' ').trim();
	if (text) return false;
	return [...element.children].every(child => child.tagName.toLowerCase() === 'br');
}

function nextListParagraph(children: Element[], startIndex: number): Element | null {
	for (let index = startIndex; index < children.length; index++) {
		const child = children[index]!;
		if (isEmptyParagraphSpacer(child)) continue;
		return isMsoListParagraph(child) ? child : null;
	}
	return null;
}

/** Converts Word pseudo-list paragraphs (`mso-list:`) into semantic list markup. */
export function reconstructMsoLists(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;

	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	reconstructMsoListChildren(doc, body);
	removeStructuralFormattingWhitespace(body);
	return body.innerHTML;
}

function reconstructMsoListChildren(doc: Document, container: Element): void {
	for (const child of [...container.children]) {
		if (!isMsoListParagraph(child)) reconstructMsoListChildren(doc, child);
	}

	const children = [...container.children];
	if (!children.some(isMsoListParagraph)) return;

	const output = doc.createDocumentFragment();
	let index = 0;

	while (index < children.length) {
		const current = children[index]!;
		if (!isMsoListParagraph(current)) {
			output.appendChild(current);
			index++;
			continue;
		}

		const group: Element[] = [];
		const rootLevel = extractLevel(current);
		const rootSignature = listPresentationSignature(current);
		const rootIdentity = listIdentity(current);
		while (index < children.length) {
			const child = children[index]!;
			if (isMsoListParagraph(child)) {
				if (group.length > 0 && startsNewRootListGroup(child, rootLevel, rootSignature, rootIdentity)) break;
				group.push(child);
				index++;
				continue;
			}
			if (isEmptyParagraphSpacer(child) && nextListParagraph(children, index + 1)) {
				const next = nextListParagraph(children, index + 1);
				if (next && group.length > 0 && startsNewRootListGroup(next, rootLevel, rootSignature, rootIdentity)) {
					index++;
					break;
				}
				index++;
				continue;
			}
			break;
		}
		output.appendChild(buildListFromParagraphs(doc, group));
	}

	container.replaceChildren(...output.childNodes);
}

function removeStructuralFormattingWhitespace(container: Element): void {
	for (const child of [...container.children]) removeStructuralFormattingWhitespace(child);
	if (!isWhitespaceFormattingContainer(container)) return;

	for (const child of [...container.childNodes]) {
		if (child.nodeType === Node.TEXT_NODE && !child.textContent?.trim()) child.remove();
	}
}

function isWhitespaceFormattingContainer(element: Element): boolean {
	return /^(?:body|table|thead|tbody|tfoot|tr|td|th|ul|ol)$/i.test(element.tagName);
}
