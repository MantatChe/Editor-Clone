// SPDX-License-Identifier: MIT

export const GREEK_NUMERIC_LIST_STYLE = 'greek-numeric';
export const GREEK_NUMERIC_COUNTER_STYLE_ATTRIBUTE = 'data-editor-clone-counter-style';

const GREEK_NUMERIC_ADDITIVE_SYMBOLS = Object.freeze([
	[9000, '͵θ'],
	[8000, '͵η'],
	[7000, '͵ζ'],
	[6000, '͵στ'],
	[5000, '͵ε'],
	[4000, '͵δ'],
	[3000, '͵γ'],
	[2000, '͵β'],
	[1000, '͵α'],
	[900, 'ϡ'],
	[800, 'ω'],
	[700, 'ψ'],
	[600, 'χ'],
	[500, 'φ'],
	[400, 'υ'],
	[300, 'τ'],
	[200, 'σ'],
	[100, 'ρ'],
	[90, 'ϟ'],
	[80, 'π'],
	[70, 'ο'],
	[60, 'ξ'],
	[50, 'ν'],
	[40, 'μ'],
	[30, 'λ'],
	[20, 'κ'],
	[10, 'ι'],
	[9, 'θ'],
	[8, 'η'],
	[7, 'ζ'],
	[6, 'στ'],
	[5, 'ε'],
	[4, 'δ'],
	[3, 'γ'],
	[2, 'β'],
	[1, 'α'],
] as const);

export const GREEK_NUMERIC_COUNTER_STYLE_CSS = [
	`@counter-style ${GREEK_NUMERIC_LIST_STYLE} {`,
	'\tsystem: additive;',
	'\trange: 1 9999;',
	`\tadditive-symbols: ${GREEK_NUMERIC_ADDITIVE_SYMBOLS.map(([value, symbol]) => `${value} "${symbol}"`).join(', ')};`,
	'\tsuffix: ". ";',
	'\tfallback: decimal;',
	'}',
].join('\n');

interface InstalledCounterStyle {
	readonly element: HTMLStyleElement;
	references: number;
}

const installedCounterStyles = new WeakMap<Document, InstalledCounterStyle>();

export interface GreekNumericCounterStyleOptions {
	/** CSP nonce copied onto the generated style element. */
	readonly nonce?: string;
}

/**
 * Converts a positive integer to additive Greek numerals.
 *
 * Six deliberately uses `στ`, matching the issue's modern textual form
 * instead of the single historical stigma glyph.
 */
export function formatGreekNumeral(value: number): string | null {
	if (!Number.isSafeInteger(value) || value < 1 || value > 9999) return null;
	let remaining = value;
	let output = '';
	for (const [numericValue, symbol] of GREEK_NUMERIC_ADDITIVE_SYMBOLS) {
		if (remaining < numericValue) continue;
		const count = Math.floor(remaining / numericValue);
		output += symbol.repeat(count);
		remaining %= numericValue;
	}
	return output || null;
}

/**
 * Installs the additive `@counter-style` once per owner document.
 *
 * The returned release function is idempotent and reference counted so
 * multiple editors can safely share one style definition.
 */
export function installGreekNumericCounterStyle(
	document: Document,
	options: GreekNumericCounterStyleOptions = {},
): () => void {
	const installed = installedCounterStyles.get(document);
	if (installed) {
		installed.references += 1;
		return createRelease(document, installed);
	}

	const element = document.createElement('style');
	element.setAttribute(GREEK_NUMERIC_COUNTER_STYLE_ATTRIBUTE, GREEK_NUMERIC_LIST_STYLE);
	if (options.nonce) element.nonce = options.nonce;
	element.textContent = GREEK_NUMERIC_COUNTER_STYLE_CSS;
	(document.head ?? document.documentElement).appendChild(element);
	const next = { element, references: 1 };
	installedCounterStyles.set(document, next);
	return createRelease(document, next);
}

function createRelease(document: Document, installed: InstalledCounterStyle): () => void {
	let released = false;
	return () => {
		if (released) return;
		released = true;
		const current = installedCounterStyles.get(document);
		if (current !== installed) return;
		current.references -= 1;
		if (current.references > 0) return;
		current.element.remove();
		installedCounterStyles.delete(document);
	};
}
