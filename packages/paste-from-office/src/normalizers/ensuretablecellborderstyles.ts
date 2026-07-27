// SPDX-License-Identifier: MIT

const TABLE_CELL_SELECTOR = 'td, th';

/** Adds a concrete border style when Office/Excel provides border width/color without a style. */
export function ensureTableCellBorderStyles(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const cell of [...body.querySelectorAll<HTMLElement>(TABLE_CELL_SELECTOR)]) {
		const style = cell.getAttribute('style');
		if (!style) continue;
		const declarations = parseStyle(style);
		if (!hasBorderWidthOrColor(declarations) || hasAnyBorderStyle(declarations)) continue;
		declarations.push(['border-style', 'solid']);
		cell.setAttribute('style', serializeStyle(declarations));
	}

	return body.innerHTML;
}

function parseStyle(style: string): Array<[string, string]> {
	const declarations: Array<[string, string]> = [];
	for (const part of style.split(';')) {
		const separator = part.indexOf(':');
		if (separator <= 0) continue;
		const property = part.slice(0, separator).trim().toLowerCase();
		const value = part.slice(separator + 1).trim();
		if (property && value) declarations.push([property, value]);
	}
	return declarations;
}

function hasBorderWidthOrColor(declarations: readonly (readonly [string, string])[]): boolean {
	return declarations.some(([property]) => /^border(?:-(?:top|right|bottom|left))?-(?:width|color)$/.test(property));
}

function hasAnyBorderStyle(declarations: readonly (readonly [string, string])[]): boolean {
	return declarations.some(([property]) => /^border(?:-(?:top|right|bottom|left))?-style$/.test(property));
}

function serializeStyle(declarations: readonly (readonly [string, string])[]): string {
	return declarations.map(([property, value]) => `${property}:${value}`).join(';');
}
