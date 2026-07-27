// SPDX-License-Identifier: MIT

/**
 * Word stores text-marker colors in the Office-only `mso-highlight` property.
 * Promote that property to a normal CSS background color before Office styles
 * are stripped, so the regular highlight upcast converter can consume it.
 */
export function promoteMsoHighlight(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const element of [...body.querySelectorAll<HTMLElement>('[style]')]) {
		const declarations = (element.getAttribute('style') ?? '')
			.split(';')
			.map(part => part.trim())
			.filter(Boolean);
		const highlight = declarations.find(declaration => {
			const separator = declaration.indexOf(':');
			return separator > 0 && declaration.slice(0, separator).trim().toLowerCase() === 'mso-highlight';
		});
		if (!highlight) continue;

		const value = highlight.slice(highlight.indexOf(':') + 1).trim();
		if (!value || /[;{}]/.test(value)) continue;
		const hasBackground = declarations.some(declaration => {
			const separator = declaration.indexOf(':');
			if (separator <= 0) return false;
			const property = declaration.slice(0, separator).trim().toLowerCase();
			return property === 'background' || property === 'background-color';
		});
		if (!hasBackground) declarations.push(`background-color:${value}`);
		element.setAttribute('style', declarations.join(';'));
	}

	return body.innerHTML;
}
