// SPDX-License-Identifier: MIT

const VALID_HTML_ATTRIBUTE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.:-]*$/u;
const UNSAFE_ATTRIBUTE_NAME_RE = /^on/i;
const URL_ATTRIBUTE_RE = /^(?:href|src|poster|cite|action|formaction|xlink:href)$/i;
const DANGEROUS_URL_VALUE_RE = /^\s*(?:javascript|vbscript|data:text\/html)\s*:/i;
const UNSAFE_ATTRIBUTE_PREFIX = 'data-editor-clone-unsafe-attribute';

export function isValidDomAttributeName(name: string): boolean {
	return VALID_HTML_ATTRIBUTE_NAME_RE.test(name);
}

export function setDomAttributeSafely(
	element: Element,
	name: string,
	value: string,
	renderUnsafeAttribute = false,
): boolean {
	const safeName = renderUnsafeAttribute && isValidDomAttributeName(name) ? name : safeDomAttributeName(name, value);
	if (!safeName) return false;
	try {
		element.setAttribute(safeName, value);
		return true;
	} catch {
		return false;
	}
}

export function safeDomAttributeName(name: string, value = ''): string | null {
	if (!isValidDomAttributeName(name)) {
		return unsafeAttributeName(name);
	}
	if (UNSAFE_ATTRIBUTE_NAME_RE.test(name) || (URL_ATTRIBUTE_RE.test(name) && DANGEROUS_URL_VALUE_RE.test(value))) {
		return unsafeAttributeName(name);
	}
	return name;
}

function unsafeAttributeName(name: string): string | null {
	const suffix = name
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_.:-]+/g, chunk =>
			[...chunk].map(char => `-${char.codePointAt(0)!.toString(16)}-`).join(''),
		)
		.replace(/^-+|-+$/g, '');
	if (!suffix) return null;
	return `${UNSAFE_ATTRIBUTE_PREFIX}-${suffix}`.slice(0, 256);
}
