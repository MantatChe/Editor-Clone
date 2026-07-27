// SPDX-License-Identifier: MIT

/**
 * CSS properties to preserve on table elements when pasting from Word.
 * Unlike stripMsoStyles which removes all mso-* properties from all elements,
 * this normalizer only strips mso-* from table elements while keeping useful styles.
 */
const TABLE_PRESERVE_PROPERTIES = new Set([
	'border',
	'border-top',
	'border-right',
	'border-bottom',
	'border-left',
	'border-color',
	'border-style',
	'border-width',
	'border-collapse',
	'border-spacing',
	'background-color',
	'background',
	'width',
	'height',
	'min-width',
	'min-height',
	'max-width',
	'max-height',
	'padding',
	'padding-top',
	'padding-right',
	'padding-bottom',
	'padding-left',
	'vertical-align',
	'text-align',
	'color',
	'font-size',
	'font-weight',
	'font-family',
]);

const TABLE_SELECTORS = 'table, thead, tbody, tfoot, tr, td, th, caption, colgroup, col';

const MSO_PREFIX_RE = /^mso-/i;

/** Preserves useful table styles from Word while stripping only mso-* prefixed properties. */
export function preserveTableStyles(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const element of [...body.querySelectorAll<HTMLElement>(TABLE_SELECTORS)]) {
		const style = element.getAttribute('style');
		if (!style) continue;

		const kept = style
			.split(';')
			.map(part => part.trim())
			.filter(Boolean)
			.filter(declaration => {
				const property = declaration.split(':', 1)[0]?.trim().toLowerCase() ?? '';
				if (!property) return false;
				// Strip mso-* properties
				if (MSO_PREFIX_RE.test(property)) return false;
				// Keep known useful properties
				return TABLE_PRESERVE_PROPERTIES.has(property);
			});

		if (kept.length === 0) element.removeAttribute('style');
		else element.setAttribute('style', kept.join('; '));
	}

	return body.innerHTML;
}
