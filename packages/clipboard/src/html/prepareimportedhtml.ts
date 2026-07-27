// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { isUnsafeCssValue } from '@editor-clone/utils';
import { prepareClipboardHtmlForInsert, readClipboardHtmlLimit } from './htmlpasteutils.js';
import { sanitizeClipboardHtml } from './sanitizeclipboardhtml.js';

const CONVERTED_UNSAFE_EMBED_ATTRIBUTE = 'data-editor-clone-converted-unsafe-embed';
const CONVERTED_UNSAFE_EMBED_SOURCE_ATTRIBUTE = 'data-editor-clone-converted-unsafe-embed-src';
const CONVERTED_IFRAME_ATTRIBUTES = [
	CONVERTED_UNSAFE_EMBED_ATTRIBUTE,
	CONVERTED_UNSAFE_EMBED_SOURCE_ATTRIBUTE,
	'sandbox',
	'loading',
	'referrerpolicy',
	'width',
	'height',
] as const;

/** Sanitizes clipboard/drop HTML and runs configured import normalizer hooks. */
export function prepareImportedHtml(editor: Editor, html: string): string | null {
	const preprocessed = applyClipboardHtmlHooks(editor, html);
	const cfHtmlUnwrapped = unwrapCfHtmlFormatEnvelope(preprocessed);
	const stylesheetInlined = inlineSimpleClipboardStylesheets(cfHtmlUnwrapped);
	const documentUnwrapped = unwrapFullDocumentClipboardHtml(stylesheetInlined);
	const unsafeEmbedConfig = readUnsafeEmbedConversionConfig(editor);
	const unsafeEmbedsConverted = convertUnsafeClipboardEmbeds(documentUnwrapped, unsafeEmbedConfig);
	const preserveConvertedIframes = unsafeEmbedConfig.enabled && !unsafeEmbedConfig.invalidElements.has('iframe');
	const metadataCleaned = cleanClipboardHtmlMetadata(unsafeEmbedsConverted, preserveConvertedIframes);
	const legacyFontNormalized = normalizeLegacyFontTags(metadataCleaned);
	const styleFiltered = filterDisallowedClipboardStyles(legacyFontNormalized, readClipboardDisallowedStyles(editor));
	const maxBytes = readClipboardHtmlLimit(editor.config.get('clipboard'));
	const sanitized = preserveConvertedIframes
		? sanitizeClipboardHtml(styleFiltered, maxBytes, {
				additionalTags: ['iframe'],
				additionalAttributes: CONVERTED_IFRAME_ATTRIBUTES,
			})
		: prepareClipboardHtmlForInsert(styleFiltered, maxBytes);
	if (!sanitized) return null;
	return removeConvertedUnsafeEmbedMarkers(normalizeClipboardBlockBoundaries(removeDuplicateClipboardIds(sanitized)));
}

interface UnsafeEmbedConversionConfig {
	readonly enabled: boolean;
	readonly invalidElements: ReadonlySet<string>;
}

function readUnsafeEmbedConversionConfig(editor: Editor): UnsafeEmbedConversionConfig {
	const clipboard = editor.config.get('clipboard') as
		| {
				readonly convertUnsafeEmbeds?: unknown;
				readonly invalidElements?: unknown;
		  }
		| undefined;
	const enabled = clipboard?.convertUnsafeEmbeds ?? editor.config.get('convert_unsafe_embeds');
	const invalidElements = clipboard?.invalidElements ?? editor.config.get('invalid_elements');
	return {
		enabled: enabled === true,
		invalidElements: normalizeInvalidElementNames(invalidElements),
	};
}

function normalizeInvalidElementNames(value: unknown): ReadonlySet<string> {
	const names =
		typeof value === 'string'
			? value.split(/[,\s]+/)
			: Array.isArray(value)
				? value.filter((item): item is string => typeof item === 'string')
				: [];
	return new Set(names.map(name => name.trim().toLowerCase()).filter(name => /^[a-z][a-z0-9-]*$/.test(name)));
}

function convertUnsafeClipboardEmbeds(html: string, config: UnsafeEmbedConversionConfig): string {
	if (!config.enabled || typeof DOMParser === 'undefined' || !html || !/<object\b/i.test(html)) return html;

	const parser = new DOMParser();
	const doc = parser.parseFromString(
		`<body><div data-editor-clone-unsafe-embed-root="true">${html}</div></body>`,
		'text/html',
	);
	const root = doc.querySelector('[data-editor-clone-unsafe-embed-root="true"]');
	if (!root) return html;

	for (const object of Array.from(root.querySelectorAll<HTMLObjectElement>('object'))) {
		if (
			config.invalidElements.has('object') ||
			config.invalidElements.has('iframe') ||
			isMediaObjectElement(object)
		) {
			object.remove();
			continue;
		}

		const source = readSafeObjectSource(object);
		if (!source) {
			object.remove();
			continue;
		}

		const iframe = doc.createElement('iframe');
		// Keep the parser inert while the remaining clipboard normalization
		// passes run. The validated URL is restored in the returned HTML.
		iframe.setAttribute('src', 'about:blank');
		copyBoundedTextAttribute(object, iframe, 'title', 512);
		copyIframeDimension(object, iframe, 'width');
		copyIframeDimension(object, iframe, 'height');
		iframe.setAttribute('sandbox', '');
		iframe.setAttribute('loading', 'lazy');
		iframe.setAttribute('referrerpolicy', 'no-referrer');
		iframe.setAttribute(CONVERTED_UNSAFE_EMBED_ATTRIBUTE, 'true');
		iframe.setAttribute(CONVERTED_UNSAFE_EMBED_SOURCE_ATTRIBUTE, source);
		object.replaceWith(iframe);
	}

	return root.innerHTML;
}

function isMediaObjectElement(object: HTMLObjectElement): boolean {
	const type = object.getAttribute('type')?.trim().toLowerCase() ?? '';
	if (/^(?:image|audio|video)\//.test(type)) return true;
	if (object.querySelector('audio,video,picture,img,source')) return true;
	const source = object.getAttribute('data')?.trim().toLowerCase() ?? '';
	return /\.(?:avif|gif|jpe?g|png|svg|webp|mp3|m4a|ogg|wav|mp4|m4v|mov|webm)(?:[?#]|$)/.test(source);
}

function readSafeObjectSource(object: HTMLObjectElement): string | null {
	const direct = object.getAttribute('data');
	const parameter = Array.from(object.querySelectorAll<HTMLParamElement>('param[name][value]')).find(param =>
		/^(?:movie|src|url)$/i.test(param.getAttribute('name')?.trim() ?? ''),
	);
	const raw = (direct || parameter?.getAttribute('value') || '').trim();
	if (!raw || /[\u0000-\u001f\u007f]/.test(raw)) return null;

	if (/^(?:\/(?!\/)|\.{1,2}\/|[?#])/.test(raw)) return raw;
	if (/^\/\//.test(raw)) return raw;
	try {
		const parsed = new URL(raw, 'https://editor-clone.invalid/');
		if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return raw;
		if (parsed.protocol === 'about:' && parsed.href === 'about:blank') return 'about:blank';
	} catch {
		return null;
	}
	return null;
}

function copyBoundedTextAttribute(source: Element, target: Element, name: string, maxLength: number): void {
	const value = source.getAttribute(name)?.trim();
	if (value) target.setAttribute(name, value.slice(0, maxLength));
}

function copyIframeDimension(source: Element, target: Element, name: 'width' | 'height'): void {
	const value = source.getAttribute(name)?.trim() ?? '';
	if (/^[1-9]\d{0,4}$/.test(value)) target.setAttribute(name, value);
}

function removeConvertedUnsafeEmbedMarkers(html: string): string {
	if (!html.includes(CONVERTED_UNSAFE_EMBED_ATTRIBUTE)) return html;
	const markerPattern = new RegExp(`\\s${CONVERTED_UNSAFE_EMBED_ATTRIBUTE}="true"`, 'i');
	const sourcePattern = new RegExp(`\\s${CONVERTED_UNSAFE_EMBED_SOURCE_ATTRIBUTE}="([^"]*)"`, 'i');
	return html.replace(/<iframe\b[^>]*>/gi, openingTag => {
		if (!markerPattern.test(openingTag)) return openingTag;
		const source = sourcePattern.exec(openingTag)?.[1];
		let cleaned = openingTag.replace(markerPattern, '').replace(sourcePattern, '');
		if (source !== undefined) {
			cleaned = /\ssrc="[^"]*"/i.test(cleaned)
				? cleaned.replace(/\ssrc="[^"]*"/i, ` src="${source}"`)
				: cleaned.replace(/^<iframe\b/i, `<iframe src="${source}"`);
		}
		return cleaned;
	});
}

export type ClipboardDisallowedStyleValue = string | readonly string[];
export type ClipboardDisallowedStyles = readonly string[] | Readonly<Record<string, ClipboardDisallowedStyleValue>>;

/**
 * Removes configured CSS properties after every clipboard normalization step
 * that can synthesize styles (including legacy `<font>` conversion).
 */
export function filterDisallowedClipboardStyles(
	html: string,
	config: ClipboardDisallowedStyles | string | null | undefined,
): string {
	const rules = normalizeDisallowedStyleRules(config);
	if (rules.size === 0 || !html || typeof DOMParser === 'undefined') return html;
	const parser = new DOMParser();
	const doc = parser.parseFromString(
		`<body><div data-editor-clone-style-filter-root="true">${html}</div></body>`,
		'text/html',
	);
	const root = doc.querySelector('[data-editor-clone-style-filter-root="true"]');
	if (!root) return html;

	for (const element of Array.from(root.querySelectorAll<HTMLElement>('[style]'))) {
		const blocked = new Set([...(rules.get('*') ?? []), ...(rules.get(element.tagName.toLowerCase()) ?? [])]);
		if (blocked.size === 0) continue;
		const declarations = parseStyleDeclarations(element.getAttribute('style') ?? '');
		for (const property of blocked) declarations.delete(property);
		const next = [...declarations].map(([property, value]) => `${property}: ${value}`).join('; ');
		if (next) element.setAttribute('style', next);
		else element.removeAttribute('style');
	}
	return root.innerHTML;
}

function readClipboardDisallowedStyles(editor: Editor): ClipboardDisallowedStyles | string | null {
	const clipboard = editor.config.get('clipboard') as
		| {
				readonly disallowedStyles?: unknown;
				readonly invalidStyles?: unknown;
		  }
		| undefined;
	const value = clipboard?.disallowedStyles ?? clipboard?.invalidStyles ?? editor.config.get('invalid_styles');
	return isClipboardDisallowedStyles(value) ? value : null;
}

function isClipboardDisallowedStyles(value: unknown): value is ClipboardDisallowedStyles | string {
	if (typeof value === 'string') return true;
	if (Array.isArray(value)) return value.every(item => typeof item === 'string');
	if (!value || typeof value !== 'object') return false;
	return Object.values(value as Record<string, unknown>).every(
		item => typeof item === 'string' || (Array.isArray(item) && item.every(value => typeof value === 'string')),
	);
}

function normalizeDisallowedStyleRules(
	config: ClipboardDisallowedStyles | string | null | undefined,
): Map<string, ReadonlySet<string>> {
	const out = new Map<string, Set<string>>();
	const add = (selector: string, value: ClipboardDisallowedStyleValue): void => {
		const properties: readonly string[] = typeof value === 'string' ? value.split(/[,\s]+/) : value;
		for (const rawSelector of selector.split(',')) {
			const normalizedSelector = rawSelector.trim().toLowerCase();
			if (normalizedSelector !== '*' && !/^[a-z][a-z0-9-]*$/.test(normalizedSelector)) continue;
			const bucket = out.get(normalizedSelector) ?? new Set<string>();
			for (const rawProperty of properties) {
				const property = rawProperty.trim().toLowerCase();
				if (/^(?:--[a-z0-9_-]+|[a-z][a-z0-9-]*)$/.test(property)) bucket.add(property);
			}
			if (bucket.size > 0) out.set(normalizedSelector, bucket);
		}
	};
	if (typeof config === 'string' || Array.isArray(config)) {
		add('*', config);
	} else if (config) {
		for (const [selector, value] of Object.entries(config)) add(selector, value);
	}
	return out;
}

const LEGACY_FONT_SIZE_KEYWORDS = ['xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large'];

/** Converts deprecated HTML font elements before the normal clipboard allowlist runs. */
function normalizeLegacyFontTags(html: string): string {
	if (typeof DOMParser === 'undefined' || !/<font\b/i.test(html)) return html;

	const parser = new DOMParser();
	const doc = parser.parseFromString(`<body><div data-editor-clone-font-root="true">${html}</div></body>`, 'text/html');
	const root = doc.querySelector('[data-editor-clone-font-root="true"]');
	if (!root) return html;

	for (const font of Array.from(root.querySelectorAll('font'))) {
		const span = doc.createElement('span');
		const styles: string[] = [];
		const existingStyle = font.getAttribute('style');
		if (existingStyle) styles.push(existingStyle);

		const size = normalizeLegacyFontSize(font.getAttribute('size'));
		if (size) styles.push(`font-size: ${size}`);
		const face = font.getAttribute('face');
		if (face) styles.push(`font-family: ${face}`);
		const color = font.getAttribute('color');
		if (color) styles.push(`color: ${color}`);
		if (styles.length > 0) span.setAttribute('style', styles.join('; '));

		for (const attribute of Array.from(font.attributes)) {
			if (
				attribute.name !== 'style' &&
				attribute.name !== 'size' &&
				attribute.name !== 'face' &&
				attribute.name !== 'color'
			) {
				span.setAttribute(attribute.name, attribute.value);
			}
		}
		while (font.firstChild) span.appendChild(font.firstChild);
		font.replaceWith(span);
	}

	return root.innerHTML;
}

function normalizeLegacyFontSize(raw: string | null): string | null {
	if (!raw) return null;
	const value = raw.trim().toLowerCase();
	if (/^[1-7]$/.test(value)) return LEGACY_FONT_SIZE_KEYWORDS[Number(value) - 1] ?? null;
	const relative = /^([+-])(\d+)$/.exec(value);
	if (!relative) return null;
	const offset = Number(relative[2]) * (relative[1] === '+' ? 1 : -1);
	const index = Math.max(0, Math.min(LEGACY_FONT_SIZE_KEYWORDS.length - 1, 3 + offset));
	return LEGACY_FONT_SIZE_KEYWORDS[index] ?? null;
}

/** Runs Office and Google Docs normalizers registered on the clipboard config. */
export function applyClipboardHtmlHooks(editor: Editor, html: string): string {
	const config = editor.config.get('clipboard') as
		| {
				prepareOfficeHtml?: unknown;
				prepareGoogleDocsHtml?: unknown;
		  }
		| undefined;
	let result = html;
	const prepareOffice = config?.prepareOfficeHtml;
	if (typeof prepareOffice === 'function') result = (prepareOffice as (value: string) => string)(result);
	const prepareGoogleDocs = config?.prepareGoogleDocsHtml;
	if (typeof prepareGoogleDocs === 'function') result = (prepareGoogleDocs as (value: string) => string)(result);
	return result;
}

const GROUPING_BLOCK_TAGS = new Set(['div', 'section', 'article', 'aside', 'header', 'footer', 'nav', 'main']);
const STRUCTURAL_BLOCK_TAGS = new Set([
	'p',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'blockquote',
	'pre',
	'ul',
	'ol',
	'table',
	'figure',
	'details',
	'dl',
	'hr',
]);
const DISCARDED_CLIPBOARD_TAGS = new Set([
	'script',
	'style',
	'iframe',
	'object',
	'embed',
	'form',
	'base',
	'link',
	'meta',
]);

interface SimpleClipboardCssRule {
	readonly selector: string;
	readonly declarations: string;
}

function inlineSimpleClipboardStylesheets(html: string): string {
	if (typeof DOMParser === 'undefined' || !html || !/<style\b/i.test(html)) return html;

	const parser = new DOMParser();
	const isFullDocument = /<(?:html|body)\b/i.test(html);
	const doc = isFullDocument
		? parser.parseFromString(html, 'text/html')
		: parser.parseFromString(`<body><div data-editor-clone-clipboard-root="true">${html}</div></body>`, 'text/html');
	const root = isFullDocument ? doc.body : doc.querySelector('[data-editor-clone-clipboard-root="true"]');
	if (!root) return html;

	const rules = Array.from(doc.querySelectorAll('style'))
		.flatMap(style => parseSimpleClipboardCssRules(style.textContent ?? ''))
		.filter(rule => isSupportedSimpleClipboardSelector(rule.selector));

	for (const rule of rules) {
		const query = selectorToClipboardQuery(rule.selector);
		for (const element of Array.from(root.querySelectorAll<HTMLElement>(query))) {
			element.setAttribute(
				'style',
				mergeClipboardStyleAttributes(element.getAttribute('style') ?? '', rule.declarations),
			);
		}
	}
	materializeInheritedClipboardTextStyles(root, doc);

	if (isFullDocument) return `<!doctype html>${doc.documentElement.outerHTML}`;
	return root.innerHTML;
}

function parseSimpleClipboardCssRules(css: string): SimpleClipboardCssRule[] {
	const out: SimpleClipboardCssRule[] = [];
	for (const match of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
		const declarations = sanitizeStylesheetDeclarations(match[2] ?? '');
		if (!declarations) continue;
		for (const selector of (match[1] ?? '').split(',')) {
			const normalized = selector.trim();
			if (normalized) out.push({ selector: normalized, declarations });
		}
	}
	return out;
}

function isSupportedSimpleClipboardSelector(selector: string): boolean {
	return /^(?:[a-z][\w-]*|\.[\w-]+|[a-z][\w-]*\.[\w-]+)$/i.test(selector);
}

function selectorToClipboardQuery(selector: string): string {
	return selector.replace(/([.#])([A-Za-z_][\w-]*)/g, (_match, prefix: string, name: string) => {
		return `${prefix}${escapeCssIdentifier(name)}`;
	});
}

function sanitizeStylesheetDeclarations(style: string): string {
	const declarations = new Map<string, string>();
	for (const declaration of splitCssDeclarations(style)) {
		const separator = declaration.indexOf(':');
		if (separator <= 0) continue;
		const property = declaration.slice(0, separator).trim().toLowerCase();
		const value = declaration.slice(separator + 1).trim();
		if (!property || !value || /^mso-/i.test(property)) continue;
		if (isUnsafeCssValue(value)) continue;
		if (property === 'font') {
			for (const [expandedProperty, expandedValue] of expandFontShorthand(value)) {
				declarations.set(expandedProperty, expandedValue);
			}
			continue;
		}
		declarations.set(property, value);
	}
	return Array.from(declarations.entries())
		.map(([property, value]) => `${property}:${value}`)
		.join(';');
}

function expandFontShorthand(value: string): Array<[string, string]> {
	const out: Array<[string, string]> = [];
	const sizeMatch = /(?:^|\s)(\d+(?:\.\d+)?(?:px|pt|em|rem|%))(?:\/[^\s]+)?/i.exec(value);
	if (sizeMatch?.[1]) out.push(['font-size', sizeMatch[1]]);
	const afterSize = sizeMatch ? value.slice((sizeMatch.index ?? 0) + sizeMatch[0].length).trim() : '';
	const family = afterSize
		.replace(/^(?:normal|italic|oblique|small-caps|bold|bolder|lighter|[1-9]00)\s+/i, '')
		.trim();
	if (family) out.push(['font-family', family]);
	return out;
}

function mergeClipboardStyleAttributes(left: string, right: string): string {
	const declarations = new Map<string, string>();
	for (const declaration of [...splitCssDeclarations(left), ...splitCssDeclarations(right)]) {
		const separator = declaration.indexOf(':');
		if (separator <= 0) continue;
		const property = declaration.slice(0, separator).trim().toLowerCase();
		const value = declaration.slice(separator + 1).trim();
		if (property && value) declarations.set(property, value);
	}
	return Array.from(declarations.entries())
		.map(([property, value]) => `${property}:${value}`)
		.join(';');
}

const INHERITED_CLIPBOARD_TEXT_STYLE_PROPERTIES = new Set([
	'font-family',
	'font-size',
	'font-weight',
	'font-style',
	'text-decoration',
	'color',
	'background-color',
]);

function materializeInheritedClipboardTextStyles(root: Element, doc: Document): void {
	for (const element of Array.from(root.querySelectorAll<HTMLElement>('[style]'))) {
		if (element.tagName.toLowerCase() === 'span') continue;
		const declarations = styleToMap(element.getAttribute('style') ?? '');
		const inherited = new Map<string, string>();
		for (const property of INHERITED_CLIPBOARD_TEXT_STYLE_PROPERTIES) {
			const value = declarations.get(property);
			if (!value) continue;
			inherited.set(property, value);
			declarations.delete(property);
		}
		if (inherited.size === 0 || element.childNodes.length === 0 || !canMaterializeInheritedTextStyles(element))
			continue;

		const span = doc.createElement('span');
		span.setAttribute('style', styleMapToString(inherited));
		while (element.firstChild) span.appendChild(element.firstChild);
		element.appendChild(span);

		const remaining = styleMapToString(declarations);
		if (remaining) element.setAttribute('style', remaining);
		else element.removeAttribute('style');
	}
}

function canMaterializeInheritedTextStyles(element: HTMLElement): boolean {
	return Array.from(element.children).every(child => {
		const tagName = child.tagName.toLowerCase();
		return !STRUCTURAL_BLOCK_TAGS.has(tagName) && !GROUPING_BLOCK_TAGS.has(tagName);
	});
}

function styleToMap(style: string): Map<string, string> {
	const declarations = new Map<string, string>();
	for (const declaration of splitCssDeclarations(style)) {
		const separator = declaration.indexOf(':');
		if (separator <= 0) continue;
		const property = declaration.slice(0, separator).trim().toLowerCase();
		const value = declaration.slice(separator + 1).trim();
		if (property && value) declarations.set(property, value);
	}
	return declarations;
}

function styleMapToString(declarations: ReadonlyMap<string, string>): string {
	return Array.from(declarations.entries())
		.map(([property, value]) => `${property}:${value}`)
		.join(';');
}

function splitCssDeclarations(style: string): string[] {
	const declarations: string[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let depth = 0;
	for (let i = 0; i < style.length; i++) {
		const char = style[i]!;
		current += char;
		if (quote) {
			if (char === quote && style[i - 1] !== '\\') quote = null;
			continue;
		}
		if (char === '"' || char === "'") quote = char;
		else if (char === '(') depth++;
		else if (char === ')') depth = Math.max(0, depth - 1);
		else if (char === ';' && depth === 0) {
			declarations.push(current.slice(0, -1).trim());
			current = '';
		}
	}
	if (current.trim()) declarations.push(current.trim());
	return declarations;
}

function escapeCssIdentifier(value: string): string {
	const globalCss = globalThis as typeof globalThis & { CSS?: { escape?: (value: string) => string } };
	return typeof globalCss.CSS?.escape === 'function'
		? globalCss.CSS.escape(value)
		: value.replace(/[^A-Za-z0-9_-]/g, char => `\\${char}`);
}

function unwrapCfHtmlFormatEnvelope(html: string): string {
	if (!isCfHtmlFormat(html)) return html;

	const markerFragment = extractCfHtmlMarkerFragment(html);
	if (markerFragment !== null) return markerFragment;

	const offsetFragment = extractCfHtmlOffsetFragment(html);
	if (offsetFragment !== null) return offsetFragment;

	return stripCfHtmlHeaderLines(html);
}

function isCfHtmlFormat(html: string): boolean {
	return /^\s*Version:\d+(?:\.\d+)?/i.test(html) && /^StartHTML:/im.test(html);
}

function extractCfHtmlMarkerFragment(html: string): string | null {
	const startMatch = /<!--\s*StartFragment\s*-->/i.exec(html);
	if (!startMatch) return null;
	const start = startMatch.index + startMatch[0].length;
	const rest = html.slice(start);
	const endMatch = /<!--\s*EndFragment\s*-->/i.exec(rest);
	const end = endMatch ? start + endMatch.index : html.length;
	return html.slice(start, end).trim();
}

function extractCfHtmlOffsetFragment(html: string): string | null {
	const start = readCfHtmlOffset(html, 'StartFragment');
	const end = readCfHtmlOffset(html, 'EndFragment');
	if (start === null || end === null) return null;
	if (start < 0 || end <= start || end > html.length) return null;
	return html.slice(start, end).trim();
}

function readCfHtmlOffset(html: string, key: 'StartFragment' | 'EndFragment'): number | null {
	const match = new RegExp(`^${key}:(\\d+)`, 'im').exec(html);
	if (!match) return null;
	const value = Number.parseInt(match[1]!, 10);
	return Number.isFinite(value) ? value : null;
}

function stripCfHtmlHeaderLines(html: string): string {
	const lines = html.split(/\r\n|\n|\r/);
	let index = 0;
	while (index < lines.length && isCfHtmlHeaderLine(lines[index]!)) index++;
	return lines.slice(index).join('\n').trim();
}

function isCfHtmlHeaderLine(line: string): boolean {
	return /^(?:Version|StartHTML|EndHTML|StartFragment|EndFragment|StartSelection|EndSelection|SourceURL):/i.test(
		line.trim(),
	);
}

function normalizeClipboardBlockBoundaries(html: string): string {
	if (typeof DOMParser === 'undefined' || typeof document === 'undefined') return html;

	const parser = new DOMParser();
	const doc = parser.parseFromString(
		`<body><div data-editor-clone-clipboard-root="true">${html}</div></body>`,
		'text/html',
	);
	const root = doc.querySelector('[data-editor-clone-clipboard-root="true"]');
	if (!root) return html;

	const normalized = doc.createDocumentFragment();
	appendBlockNormalizedChildren(root, normalized, doc);

	const container = doc.createElement('div');
	container.appendChild(normalized);
	return container.innerHTML.trim();
}

function removeDuplicateClipboardIds(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;

	const parser = new DOMParser();
	const doc = parser.parseFromString(
		`<body><div data-editor-clone-clipboard-root="true">${html}</div></body>`,
		'text/html',
	);
	const root = doc.querySelector('[data-editor-clone-clipboard-root="true"]');
	if (!root) return html;

	const seen = new Set<string>();
	for (const element of Array.from(root.querySelectorAll<HTMLElement>('[id]'))) {
		const id = element.getAttribute('id')?.trim() ?? '';
		if (!id || seen.has(id)) {
			element.removeAttribute('id');
			continue;
		}
		seen.add(id);
	}

	return root.innerHTML;
}

function cleanClipboardHtmlMetadata(html: string, preserveConvertedIframes = false): string {
	if (typeof DOMParser === 'undefined' || !html) return html;

	const parser = new DOMParser();
	const doc = parser.parseFromString(
		`<body><div data-editor-clone-clipboard-root="true">${html}</div></body>`,
		'text/html',
	);
	const root = doc.querySelector('[data-editor-clone-clipboard-root="true"]');
	if (!root) return html;

	for (const element of Array.from(root.querySelectorAll<HTMLElement>([...DISCARDED_CLIPBOARD_TAGS].join(',')))) {
		if (preserveConvertedIframes && isConvertedUnsafeIframe(element)) continue;
		element.remove();
	}

	for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>('a[name], a[id]'))) {
		if (anchor.hasAttribute('href')) continue;
		const bookmarkName = anchor.getAttribute('name') ?? anchor.getAttribute('id') ?? '';
		if (!isOfficeBookmarkName(bookmarkName)) continue;
		unwrapElement(anchor);
	}

	for (const element of Array.from(root.querySelectorAll<HTMLElement>('[class]'))) {
		const className = element.getAttribute('class') ?? '';
		const kept = className.split(/\s+/).filter(token => token && !isClipboardMetadataClass(token));
		if (kept.length > 0) element.setAttribute('class', kept.join(' '));
		else element.removeAttribute('class');
	}

	for (const element of Array.from(root.querySelectorAll<HTMLElement>('[style]'))) {
		const style = sanitizeClipboardStyle(element.getAttribute('style') ?? '');
		if (style) element.setAttribute('style', style);
		else element.removeAttribute('style');
	}

	return root.innerHTML;
}

function unwrapFullDocumentClipboardHtml(html: string): string {
	if (typeof DOMParser === 'undefined' || !html || !/<(?:html|body)\b/i.test(html)) return html;

	const parser = new DOMParser();
	const doc = parser.parseFromString(html, 'text/html');
	return doc.body?.innerHTML?.trim() || html;
}

function isOfficeBookmarkName(value: string): boolean {
	const normalized = value.trim();
	return /^OLE_LINK\d*$/i.test(normalized) || /^_?GoBack$/i.test(normalized);
}

function unwrapElement(element: Element): void {
	const parent = element.parentNode;
	if (!parent) return;
	while (element.firstChild) parent.insertBefore(element.firstChild, element);
	parent.removeChild(element);
}

function isClipboardMetadataClass(token: string): boolean {
	return /(?:^|;)docData(?:;|$)|(?:^|;)DOCY(?:;|$)/i.test(token);
}

function sanitizeClipboardStyle(style: string): string {
	const declarations = style
		.split(';')
		.map(part => {
			const index = part.indexOf(':');
			if (index <= 0) return null;
			const property = part.slice(0, index).trim().toLowerCase();
			const value = part.slice(index + 1).trim();
			return property && value ? { property, value } : null;
		})
		.filter((declaration): declaration is { property: string; value: string } => Boolean(declaration));

	const hasDangerousPosition = declarations.some(
		({ property, value }) => property === 'position' && /^(?:fixed|absolute)$/i.test(value),
	);
	const dangerousCompanions = new Set(['position', 'top', 'right', 'bottom', 'left', 'z-index']);

	return declarations
		.filter(({ property }) => !(hasDangerousPosition && dangerousCompanions.has(property)))
		.map(({ property, value }) => `${property}: ${value}`)
		.join('; ');
}

function appendBlockNormalizedChildren(source: Element, target: ParentNode, doc: Document): void {
	let inlineParagraph: HTMLElement | null = null;
	const flushInlineParagraph = (): void => {
		if (inlineParagraph && paragraphHasContent(inlineParagraph)) {
			target.appendChild(inlineParagraph);
		}
		inlineParagraph = null;
	};
	const ensureInlineParagraph = (): HTMLElement => {
		if (!inlineParagraph) inlineParagraph = doc.createElement('p');
		return inlineParagraph;
	};

	const children = Array.from(source.childNodes);
	for (let index = 0; index < children.length; index++) {
		const child = children[index]!;

		if (isIgnorableBoundaryWhitespace(child)) continue;
		if (isDiscardedClipboardElement(child)) continue;

		if (isElementNamed(child, 'br')) {
			let brCount = 1;
			while (index + 1 < children.length && isElementNamed(children[index + 1]!, 'br')) {
				brCount += 1;
				index += 1;
			}

			if (brCount === 1 && appendInlineBreakIfNeeded(inlineParagraph, child)) {
				continue;
			}

			flushInlineParagraph();
			appendEmptyParagraph(target, doc);
			for (let extra = 2; extra < brCount; extra += 2) {
				appendEmptyParagraph(target, doc);
			}
			continue;
		}

		if (isBlockBoundaryElement(child)) {
			flushInlineParagraph();
			for (const normalizedBlock of normalizeBlockBoundaryElement(child, doc)) {
				target.appendChild(normalizedBlock);
			}
			continue;
		}

		ensureInlineParagraph().appendChild(normalizeInlineNode(child, doc));
	}

	flushInlineParagraph();
}

function normalizeBlockBoundaryElement(node: Node, doc: Document): Node[] {
	if (node.nodeType !== Node.ELEMENT_NODE) return [normalizeInlineNode(node, doc)];

	const element = node as HTMLElement;
	const tag = element.tagName.toLowerCase();
	if (isHtmlEmbedClipboardWrapper(element)) {
		return [normalizeElementDeep(element, doc)];
	}
	if (isDisplayBlockBoundaryElement(element) && !STRUCTURAL_BLOCK_TAGS.has(tag) && !GROUPING_BLOCK_TAGS.has(tag)) {
		const paragraph = doc.createElement('p');
		copyAttributesWithoutDisplayBlock(element, paragraph);
		for (const child of Array.from(element.childNodes)) {
			paragraph.appendChild(normalizeInlineNode(child, doc));
		}
		return [paragraph];
	}
	if (GROUPING_BLOCK_TAGS.has(tag)) {
		if (groupingElementHasBlockBoundaries(element)) {
			const fragment = doc.createDocumentFragment();
			appendBlockNormalizedChildren(element, fragment, doc);
			return Array.from(fragment.childNodes);
		}

		const paragraph = doc.createElement('p');
		copyAttributes(element, paragraph);
		for (const child of Array.from(element.childNodes)) {
			paragraph.appendChild(normalizeInlineNode(child, doc));
		}
		return [paragraph];
	}

	return [normalizeElementDeep(element, doc)];
}

function isHtmlEmbedClipboardWrapper(element: Element): boolean {
	return (
		element.tagName.toLowerCase() === 'div' &&
		element.getAttribute('data-editor-clone-html-embed') === 'true' &&
		element.classList.contains('raw-html-embed')
	);
}

function normalizeInlineNode(node: Node, doc: Document, preserveWhitespace = false): Node {
	if (node.nodeType !== Node.ELEMENT_NODE) {
		if (node.nodeType !== Node.TEXT_NODE || preserveWhitespace) return node.cloneNode(true);
		return normalizeInlineTextNode(node as Text, doc);
	}
	if (isDiscardedClipboardElement(node)) return doc.createTextNode('');

	const element = node as HTMLElement;
	if (isBlockBoundaryElement(element)) {
		const span = doc.createElement('span');
		for (const child of Array.from(element.childNodes)) {
			span.appendChild(normalizeInlineNode(child, doc, preservesInlineWhitespace(element)));
		}
		return span;
	}

	return normalizeElementDeep(element, doc);
}

function normalizeInlineTextNode(node: Text, doc: Document): Text {
	const text = node.textContent ?? '';
	if (!/[\r\n]/.test(text)) return node.cloneNode(true) as Text;
	return doc.createTextNode(text.replace(/[ \t\f\v]*(?:\r\n?|\n)+[ \t\f\v]*/g, ' '));
}

function preservesInlineWhitespace(element: Element): boolean {
	const tag = element.tagName.toLowerCase();
	return tag === 'pre' || tag === 'code' || tag === 'textarea';
}

function normalizeElementDeep(element: HTMLElement, doc: Document): HTMLElement {
	const tag = element.tagName.toLowerCase();
	const clone = doc.createElement(tag);
	copyAttributes(element, clone);
	if (isFillerBreakOnlyBlock(element)) return clone;
	const preserveWhitespace = preservesInlineWhitespace(element);
	for (const child of Array.from(element.childNodes)) {
		if (canContainBlockBoundaryChildren(tag) && isBlockBoundaryElement(child)) {
			for (const normalizedBlock of normalizeBlockBoundaryElement(child, doc)) {
				clone.appendChild(normalizedBlock);
			}
			continue;
		}
		clone.appendChild(normalizeInlineNode(child, doc, preserveWhitespace));
	}
	return clone;
}

function isFillerBreakOnlyBlock(element: HTMLElement): boolean {
	const tag = element.tagName.toLowerCase();
	if (!['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) return false;
	const meaningfulChildren = Array.from(element.childNodes).filter(child => !isIgnorableBoundaryWhitespace(child));
	return meaningfulChildren.length > 0 && meaningfulChildren.every(child => isElementNamed(child, 'br'));
}

function canContainBlockBoundaryChildren(tag: string): boolean {
	return !['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'code'].includes(tag);
}

function groupingElementHasBlockBoundaries(element: Element): boolean {
	let previousWasBr = false;
	for (const child of Array.from(element.childNodes)) {
		if (isIgnorableBoundaryWhitespace(child)) continue;
		if (isDiscardedClipboardElement(child)) continue;
		if (isElementNamed(child, 'br')) {
			if (previousWasBr) return true;
			previousWasBr = true;
			continue;
		}
		previousWasBr = false;
		if (isBlockBoundaryElement(child)) return true;
	}
	return false;
}

function isBlockBoundaryElement(node: Node): boolean {
	if (node.nodeType !== Node.ELEMENT_NODE) return false;
	const element = node as HTMLElement;
	const tag = element.tagName.toLowerCase();
	return (
		STRUCTURAL_BLOCK_TAGS.has(tag) ||
		GROUPING_BLOCK_TAGS.has(tag) ||
		isConvertedUnsafeIframe(element) ||
		isDisplayBlockBoundaryElement(element)
	);
}

function isDiscardedClipboardElement(node: Node): boolean {
	return (
		node.nodeType === Node.ELEMENT_NODE &&
		DISCARDED_CLIPBOARD_TAGS.has((node as HTMLElement).tagName.toLowerCase()) &&
		!isConvertedUnsafeIframe(node as HTMLElement)
	);
}

function isConvertedUnsafeIframe(element: Element): boolean {
	return (
		element.tagName.toLowerCase() === 'iframe' && element.getAttribute(CONVERTED_UNSAFE_EMBED_ATTRIBUTE) === 'true'
	);
}

function isElementNamed(node: Node, name: string): boolean {
	return node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName.toLowerCase() === name;
}

function isIgnorableBoundaryWhitespace(node: Node): boolean {
	return node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() === '';
}

function paragraphHasContent(paragraph: HTMLElement): boolean {
	return Array.from(paragraph.childNodes).some(node => {
		if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').length > 0;
		return true;
	});
}

function appendInlineBreakIfNeeded(paragraph: HTMLElement | null, br: Node): boolean {
	if (!paragraph || !paragraphHasContent(paragraph)) return false;
	paragraph.appendChild(br.cloneNode(true));
	return true;
}

function appendEmptyParagraph(target: ParentNode, doc: Document): void {
	target.appendChild(doc.createElement('p'));
}

function copyAttributes(from: Element, to: Element): void {
	for (const attr of Array.from(from.attributes)) {
		to.setAttribute(attr.name, attr.value);
	}
}

function copyAttributesWithoutDisplayBlock(from: Element, to: Element): void {
	for (const attr of Array.from(from.attributes)) {
		if (attr.name.toLowerCase() !== 'style') {
			to.setAttribute(attr.name, attr.value);
			continue;
		}
		const style = removeDisplayDeclaration(attr.value);
		if (style) to.setAttribute(attr.name, style);
	}
}

function isDisplayBlockBoundaryElement(element: HTMLElement): boolean {
	const declarations = parseStyleDeclarations(element.getAttribute('style') ?? '');
	const display = declarations.get('display')?.toLowerCase();
	return display === 'block';
}

function removeDisplayDeclaration(style: string): string {
	const declarations = [...parseStyleDeclarations(style)]
		.filter(([property]) => property !== 'display')
		.map(([property, value]) => `${property}: ${value}`);
	return declarations.join('; ');
}

function parseStyleDeclarations(style: string): Map<string, string> {
	const declarations = new Map<string, string>();
	for (const part of style.split(';')) {
		const index = part.indexOf(':');
		if (index === -1) continue;
		const property = part.slice(0, index).trim().toLowerCase();
		const value = part.slice(index + 1).trim();
		if (!property || !value) continue;
		declarations.set(property, value);
	}
	return declarations;
}
