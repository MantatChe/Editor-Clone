// SPDX-License-Identifier: MIT

const CSS_RULE_RE = /(?:@page|[.#]?\w[\w\s.,:#>+~*="'|^-]*)\{[^{}]*\}/gi;
const OFFICE_CSS_SIGNATURE_RE =
	/\bmso-|\.xl\d+\b|mso-number-format|mso-displayed-|urn:schemas-microsoft-com:office|tab-stops\s*:/i;

/** Removes Office/Excel stylesheet rules that arrived as visible body text instead of as a `<style>` element. */
export function stripOrphanOfficeCssText(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	for (const node of collectTextNodes(body)) {
		if (node.parentElement && /^(?:style|script)$/i.test(node.parentElement.tagName)) continue;
		const text = node.textContent ?? '';
		if (!looksLikeOfficeCssText(text)) continue;
		const cleaned = text.replace(CSS_RULE_RE, '').replace(/\s+/g, ' ').trim();
		if (cleaned) node.textContent = cleaned;
		else node.remove();
	}

	return body.innerHTML;
}

function collectTextNodes(root: HTMLElement): Text[] {
	const nodes: Text[] = [];
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let current = walker.nextNode();
	while (current) {
		nodes.push(current as Text);
		current = walker.nextNode();
	}
	return nodes;
}

function looksLikeOfficeCssText(text: string): boolean {
	if (!text.includes('{') || !text.includes('}')) return false;
	return OFFICE_CSS_SIGNATURE_RE.test(text);
}
