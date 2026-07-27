// SPDX-License-Identifier: MIT

import { parseCssRules, parseStyleAttribute } from './cssparser.js';
import { calculateSelectorSpecificity, compareSpecificity, INLINE_STYLE_SPECIFICITY } from './specificity.js';
import type {
	InlineStylesOptions,
	InlineStyleSheetInput,
	ParsedInlineStyleDeclaration,
	ParsedInlineStyleRule,
} from './types.js';

interface CascadedDeclaration extends ParsedInlineStyleDeclaration {
	readonly specificity: ReturnType<typeof calculateSelectorSpecificity>;
	readonly order: number;
}

interface StylesheetSource {
	readonly css: string;
	readonly id?: string;
}

export function inlineStyles(html: string, options: InlineStylesOptions = {}): string {
	if (typeof DOMParser === 'undefined') throw new Error('inlineStyles requires DOMParser');
	const isFullDocument = /<!doctype\s+html|<html[\s>]|<body[\s>]/iu.test(html);
	const document = new DOMParser().parseFromString(isFullDocument ? html : `<body>${html}</body>`, 'text/html');
	const styleElements = [...document.querySelectorAll('style')];
	const sources: StylesheetSource[] = [];

	if (options.includeDocumentStyleElements !== false) {
		for (const [index, element] of styleElements.entries()) {
			const css = element.textContent?.trim();
			if (css) sources.push({ css, id: element.getAttribute('data-inline-style-id') ?? `style:${index}` });
		}
	}
	if (options.removeStyleElements !== false) {
		for (const element of styleElements) element.remove();
	}
	for (const source of normalizeStyleSheetSources(options.styleSheets)) sources.push(source);

	const rules = sources.flatMap(source =>
		parseCssRules(source.css, { inlineConditionalRules: options.inlineConditionalRules === true }),
	);
	applyRules(document, rules, options);

	return isFullDocument ? serializeDocument(document) : (document.body?.innerHTML ?? '');
}

function applyRules(document: Document, rules: readonly ParsedInlineStyleRule[], options: InlineStylesOptions): void {
	const declarationsByElement = new Map<Element, Map<string, CascadedDeclaration>>();
	if (options.preserveExistingInlineStyles !== false) seedInlineStyles(document, declarationsByElement);

	for (const rule of rules) {
		let elements: Element[];
		try {
			elements = [...document.querySelectorAll(rule.selector)];
		} catch {
			continue;
		}
		const specificity = calculateSelectorSpecificity(rule.selector);
		for (const element of elements) {
			const declarations = declarationsByElement.get(element) ?? new Map<string, CascadedDeclaration>();
			for (const declaration of rule.declarations) {
				const candidate = { ...declaration, specificity, order: rule.order };
				const previous = declarations.get(declaration.property);
				if (!previous || declarationWins(candidate, previous))
					declarations.set(declaration.property, candidate);
			}
			declarationsByElement.set(element, declarations);
		}
	}

	for (const [element, declarations] of declarationsByElement) {
		if (declarations.size === 0) {
			element.removeAttribute('style');
			continue;
		}
		element.setAttribute('style', serializeDeclarations([...declarations.values()]));
	}
}

function seedInlineStyles(
	document: Document,
	declarationsByElement: Map<Element, Map<string, CascadedDeclaration>>,
): void {
	for (const element of document.querySelectorAll('[style]')) {
		const declarations = new Map<string, CascadedDeclaration>();
		for (const declaration of parseStyleAttribute(element.getAttribute('style') ?? '')) {
			declarations.set(declaration.property, {
				...declaration,
				specificity: INLINE_STYLE_SPECIFICITY,
				order: -1,
			});
		}
		declarationsByElement.set(element, declarations);
	}
}

function declarationWins(candidate: CascadedDeclaration, previous: CascadedDeclaration): boolean {
	if (candidate.important !== previous.important) return candidate.important;
	const specificity = compareSpecificity(candidate.specificity, previous.specificity);
	if (specificity !== 0) return specificity > 0;
	return candidate.order >= previous.order;
}

function serializeDeclarations(declarations: readonly CascadedDeclaration[]): string {
	return declarations
		.map(
			declaration =>
				`${declaration.property}: ${declaration.value}${declaration.important ? ' !important' : ''};`,
		)
		.join(' ');
}

function normalizeStyleSheetSources(input: InlineStylesOptions['styleSheets']): StylesheetSource[] {
	const values = input === undefined ? [] : Array.isArray(input) ? input : [input];
	return values
		.map(value => normalizeStyleSheetSource(value))
		.filter((value): value is StylesheetSource => value !== null);
}

function normalizeStyleSheetSource(input: InlineStyleSheetInput): StylesheetSource | null {
	if (typeof input === 'string') return input.trim() ? { css: input } : null;
	const css = input.css.trim();
	return css ? { css, id: input.id } : null;
}

function serializeDocument(document: Document): string {
	const doctype = document.doctype ? `<!DOCTYPE ${document.doctype.name}>` : '';
	return `${doctype}${document.documentElement.outerHTML}`;
}
