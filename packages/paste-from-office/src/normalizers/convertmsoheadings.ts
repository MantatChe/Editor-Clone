// SPDX-License-Identifier: MIT

const MSO_STYLE_NAME_RE = /(?:^|;)\s*mso-style-name\s*:\s*(?:"([^"]+)"|'([^']+)'|([^;]+))/i;

function readMsoStyleName(style: string): string {
	const match = MSO_STYLE_NAME_RE.exec(style);
	return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim();
}

function levelFromHeadingName(name: string): number | null {
	const normalized = name.replace(/\s+/g, ' ').trim();
	if (/^title$/i.test(normalized)) return 1;
	if (/^subtitle$/i.test(normalized)) return 2;
	const match = /^heading\s*([1-6])$/i.exec(normalized);
	return match ? Number.parseInt(match[1]!, 10) : null;
}

function detectHeadingLevel(paragraph: HTMLElement): number | null {
	const cls = paragraph.getAttribute('class') ?? '';
	if (/\bMsoTitle\b/i.test(cls)) return 1;
	if (/\bMsoSubtitle\b/i.test(cls)) return 2;

	const classMatch = /\bMsoHeading([1-6])\b/i.exec(cls);
	if (classMatch) return Number.parseInt(classMatch[1]!, 10);

	const styleName = readMsoStyleName(paragraph.getAttribute('style') ?? '');
	return styleName ? levelFromHeadingName(styleName) : null;
}

function removeWordListMarkers(element: HTMLElement): void {
	for (const marker of [
		...element.querySelectorAll<HTMLElement>('span[style*="mso-list:Ignore" i], span[style*="mso-list:ignore"]'),
	]) {
		marker.remove();
	}
}

function trimBoundaryWhitespace(element: HTMLElement): void {
	while (element.firstChild?.nodeType === Node.TEXT_NODE && !element.firstChild.textContent?.trim()) {
		element.firstChild.remove();
	}

	while (element.lastChild?.nodeType === Node.TEXT_NODE && !element.lastChild.textContent?.trim()) {
		element.lastChild.remove();
	}

	if (element.firstChild?.nodeType === Node.TEXT_NODE && element.firstChild.textContent) {
		element.firstChild.textContent = element.firstChild.textContent.replace(/^\s+/, '');
	}

	if (element.lastChild?.nodeType === Node.TEXT_NODE && element.lastChild.textContent) {
		element.lastChild.textContent = element.lastChild.textContent.replace(/\s+$/, '');
	}
}

/** Converts Word title/heading paragraphs into semantic heading elements before list reconstruction. */
export function convertMsoHeadings(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const paragraph of [...body.querySelectorAll<HTMLElement>('p')]) {
		const level = detectHeadingLevel(paragraph);
		if (!level) continue;

		const heading = doc.createElement(`h${level}`);
		while (paragraph.firstChild) heading.appendChild(paragraph.firstChild);
		removeWordListMarkers(heading);
		trimBoundaryWhitespace(heading);
		paragraph.replaceWith(heading);
	}

	return body.innerHTML;
}
