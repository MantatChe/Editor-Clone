// SPDX-License-Identifier: MIT

const OFFICE_STYLE_PREFIX_RE = /^(?:mso-|tab-stops$|language$|font-kerning$)/i;

/** Removes Office-only CSS declarations while preserving ordinary inline styles/classes. */
export function stripMsoStyles(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const element of [...body.querySelectorAll<HTMLElement>('[style]')]) {
		const declarations = (element.getAttribute('style') ?? '')
			.split(';')
			.map(part => part.trim())
			.filter(Boolean);
		const hasOrdinaryFontFamily = declarations.some(declaration => {
			const [property] = splitCssDeclaration(declaration);
			return property.toLowerCase() === 'font-family';
		});
		const promotedFontFamily = hasOrdinaryFontFamily ? null : findPromotableMsoFontFamily(declarations);
		const kept = declarations.filter(declaration => {
			const [property, value] = splitCssDeclaration(declaration);
			return (
				property !== '' &&
				!OFFICE_STYLE_PREFIX_RE.test(property) &&
				!isWordListMarkerLayoutStyle(element, property) &&
				!isFloatingOfficeTableLayoutStyle(element, property, value) &&
				!isDefaultListSpacingStyle(element, property, value)
			);
		});
		if (promotedFontFamily) kept.unshift(`font-family:${promotedFontFamily}`);
		if (kept.length === 0) element.removeAttribute('style');
		else element.setAttribute('style', kept.join(';'));
	}

	for (const list of [...body.querySelectorAll<HTMLOListElement>('ol[type]')]) {
		if ((list.getAttribute('type') ?? '').trim() === '1') list.removeAttribute('type');
	}

	for (const table of [...body.querySelectorAll<HTMLTableElement>('table[class]')]) {
		const kept = (table.getAttribute('class') ?? '')
			.split(/\s+/)
			.map(token => token.trim())
			.filter(Boolean)
			.filter(token => !/^Mso/i.test(token));
		if (kept.length === 0) table.removeAttribute('class');
		else table.setAttribute('class', kept.join(' '));
	}

	return body.innerHTML;
}

function isFloatingOfficeTableLayoutStyle(element: HTMLElement, property: string, value: string): boolean {
	if (element.tagName.toLowerCase() !== 'table') return false;
	const normalizedProperty = property.toLowerCase();
	const normalizedValue = value.trim().toLowerCase();
	if (normalizedProperty === 'float' && normalizedValue !== 'none') return true;
	return normalizedProperty === 'display' && /^(?:inline|inline-table)$/i.test(normalizedValue);
}

function isWordListMarkerLayoutStyle(element: HTMLElement, property: string): boolean {
	return element.tagName.toLowerCase() === 'li' && property.toLowerCase() === 'text-indent';
}

function isDefaultListSpacingStyle(element: HTMLElement, property: string, value: string): boolean {
	if (!/^(?:ol|ul|li)$/i.test(element.tagName)) return false;
	if (!/^margin(?:-(?:left|right|top|bottom))?$/i.test(property)) return false;
	return /^0(?:\.0+)?(?:px|pt|pc|mm|cm|in|em|rem|%)?$/i.test(value.trim());
}

function findPromotableMsoFontFamily(declarations: readonly string[]): string | null {
	for (const declaration of declarations) {
		const [property, value] = splitCssDeclaration(declaration);
		if (property.toLowerCase() !== 'mso-bidi-font-family') continue;
		const trimmed = value.trim();
		if (trimmed) return trimmed;
	}
	return null;
}

function splitCssDeclaration(declaration: string): readonly [string, string] {
	const index = declaration.indexOf(':');
	if (index <= 0) return ['', ''];
	return [declaration.slice(0, index).trim(), declaration.slice(index + 1).trim()];
}
