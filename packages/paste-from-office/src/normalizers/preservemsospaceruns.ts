// SPDX-License-Identifier: MIT

function preserveSpacerunText(text: string): string {
	return text.replace(/[ \t]/g, '\u00a0');
}

/** Converts Word `mso-spacerun:yes` whitespace spans into non-collapsing text. */
export function preserveMsoSpaceruns(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const span of [...body.querySelectorAll<HTMLElement>('span[style]')]) {
		const style = span.getAttribute('style') ?? '';
		if (!/mso-spacerun\s*:\s*yes/i.test(style)) continue;
		if (span.childElementCount > 0) continue;
		span.textContent = preserveSpacerunText(span.textContent ?? '');
	}

	return body.innerHTML;
}
