// SPDX-License-Identifier: MIT

import DOMPurify, { type Config as DomPurifyConfig } from 'dompurify';
import { stripCssComments } from '@editor-clone/utils';
import { ViewDocumentFragment } from '../view/documentfragment.js';
import ContainerElement from '../view/containerelement.js';
import EditableElement from '../view/editableelement.js';
import EmptyElement from '../view/emptyelement.js';
import RawElement from '../view/rawelement.js';
import ViewText from '../view/text.js';
import type ViewElement from '../view/element.js';
import type ViewDocument from '../view/document.js';
import { HtmlWriter } from './htmlwriter.js';
import {
	decodeHtmlCommentAttribute,
	encodeHtmlComments,
	HTML_COMMENT_DATA_ATTR,
	HTML_COMMENT_PLACEHOLDER_ATTR,
	HTML_COMMENT_VIEW,
} from './htmlcommentutils.js';
import type { DataProcessor, FillerType, RawContentMatcher } from './dataprocessor.js';

const VOID_ELEMENTS = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'param',
	'source',
	'track',
	'wbr',
]);

/**
 * Tags DOMPurify removes by default; stripped explicitly when the host DOM is incomplete.
 *
 * @see https://github.com/cure53/DOMPurify
 * @see https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
 */
const FORBIDDEN_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'base', 'link', 'meta']);

const WRAPPER_ATTR = 'data-editor-clone-wrapper';
const PROTECTED_CONTENT_TAG = 'editor-protected';
const PROTECTED_CONTENT_ATTR = 'data-editor-clone-protected';
const FORBIDDEN_SUBRESOURCE_TAG = /<\s*(iframe|frame|embed|object|link|base)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const FORBIDDEN_SUBRESOURCE_ATTR = /\s(?:src|srcdoc|data|href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi;
const DANGEROUS_URL_VALUE_RE = /^\s*(?:javascript|vbscript|data:text\/html)\s*:/i;
const HTML_PARSER_SHAPE_SENSITIVE_TAGS = new Set([
	'caption',
	'col',
	'colgroup',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
]);
const SYNTHETIC_XMLNS_URI_PREFIX = 'urn:editor-clone-shape-preserving-prefix:';
const DEFAULT_ALLOWED_DATA_ATTRS = [
	'data-editor-clone-media-embed',
	'data-editor-clone-audio-embed',
	'data-audio-src',
	'data-audio-asset-id',
	'data-audio-mime-type',
	'data-editor-clone-rich-embed-card',
	'data-card-url',
	'data-card-title',
	'data-card-description',
	'data-card-image',
	'data-card-provider',
	'data-editor-clone-diagram',
	'data-editor-clone-diagram-status',
	'data-editor-clone-diagram-error',
	'data-editor-clone-diagram-preview',
	'data-diagram-language',
	'data-editor-clone-footnotes',
	'data-footnote-id',
	'data-editor-clone-page-break',
	'data-editor-clone-legal-list',
	'data-editor-clone-legal-list-level',
	'data-editor-clone-list-number',
	'data-editor-clone-math',
	'data-editor-clone-math-source',
	'data-editor-clone-math-status',
	'data-editor-clone-math-error',
	'data-editor-clone-math-preview',
	'data-code-title',
	'data-code-line-numbers',
	'data-oembed-url',
	'data-provider',
	'data-url',
	'data-editor-clone-style-width',
	'data-editor-clone-style-height',
];

export interface HtmlDataProcessorOptions {
	allowedTags?: string[];
	allowedAttributes?: string[];
	allowDataAttr?: boolean;
}

/** A deterministic source-text transformation applied before HTML parsing. */
export interface HtmlContentFilterRule {
	readonly pattern: RegExp;
	readonly replacement?: string;
}

/**
 * HTML {@link DataProcessor} using DOMParser for ingest and {@link HtmlWriter}
 * for egress. Ingest is sanitized with DOMPurify before tree walking.
 *
 * ## Sanitization policy
 * - DOMPurify runs synchronously on every `toView` call — **O(|html|)** CPU.
 * - Default allow-list follows DOMPurify 3.x (ARIA, `lang`, `dir`, `tabindex`,
 *   `contenteditable` survive unless overridden).
 * - `_stripForbiddenNodes` removes `FORBIDDEN_TAGS` and strips `on*` /
 *   `javascript:` URLs as defense-in-depth beyond DOMPurify in incomplete DOM
 *   hosts (e.g. happy-dom).
 * - A temporary `<div data-editor-clone-wrapper>` wraps input so
 *   `RETURN_DOM_FRAGMENT` preserves block tags in non-browser runtimes.
 * - `toData` does **not** re-sanitize (engine-controlled egress).
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html
 * @see https://dom.spec.whatwg.org/#interface-domparser
 * @see https://github.com/cure53/DOMPurify
 * @see https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
 */
export default class HtmlDataProcessor implements DataProcessor {
	private readonly _writer = new HtmlWriter();
	private readonly _rawMatchers: RawContentMatcher[] = [];
	private _fillerType: FillerType = 'default';
	private readonly _options: HtmlDataProcessorOptions;
	private _purifyConfig: DomPurifyConfig | null = null;
	private _purifyInstance: { sanitize: (dirty: string, cfg?: DomPurifyConfig) => string | DocumentFragment } | null =
		null;
	private _preserveHtmlComments = false;
	private _allowStyleElements = false;
	private _allowIframeElements = false;
	private _allowFormElements = false;
	private _allowAdditionalDataAttributes = false;
	private readonly _additionalAllowedTags = new Set<string>();
	private readonly _customVoidElements = new Set<string>();
	private _protectedContentPatterns: RegExp[] = [];
	private readonly _protectedContentValues = new Set<string>();
	private _contentFilterRules: Array<{ readonly pattern: RegExp; readonly replacement: string }> = [];

	constructor(options: HtmlDataProcessorOptions = {}) {
		this._options = options;
	}

	registerRawContentMatcher(matcher: RawContentMatcher): void {
		this._rawMatchers.push(matcher);
	}

	useFillerType(type: FillerType): void {
		this._fillerType = type;
	}

	/** Enables placeholder encoding so `<!-- … -->` survives DOMParser ingest. */
	enableCommentPreservation(enabled = true): void {
		this._preserveHtmlComments = enabled;
		this._purifyConfig = null;
	}

	/**
	 * Allows inert `<style>` elements to survive input sanitization.
	 *
	 * This is intentionally opt-in because CSS can otherwise become a network /
	 * script-adjacent channel. Even when enabled, executable CSS patterns such as
	 * `@import`, `expression()`, and `javascript:`/`vbscript:`/HTML-data URLs are
	 * stripped before view conversion.
	 */
	allowStyleElements(enabled = true): void {
		this._allowStyleElements = enabled;
		this._purifyConfig = null;
	}

	/**
	 * Allows inert `<iframe>` elements to survive input sanitization for an
	 * explicit GHS allow rule. Event handlers, `srcdoc`, and script URLs remain
	 * stripped before view conversion.
	 */
	allowIframeElements(enabled = true): void {
		this._allowIframeElements = enabled;
		this._purifyConfig = null;
	}

	/**
	 * Allows explicitly configured form containers to survive input sanitization.
	 *
	 * Forms remain blocked by default because submitting editor-owned content can
	 * navigate the host page. Feature integrations enabling this boundary must
	 * prevent submission in the editing view and still apply attribute/URL policy.
	 */
	allowFormElements(enabled = true): void {
		this._allowFormElements = enabled;
		this._purifyConfig = null;
	}

	/**
	 * Adds explicit non-standard element names that may pass the initial HTML sanitizer.
	 *
	 * Feature-level converters still decide whether the tags become editor data.
	 * Forbidden active-content tags remain blocked unless enabled by their dedicated
	 * opt-in methods above.
	 */
	allowAdditionalElementNames(names: readonly string[]): void {
		let changed = false;
		for (const name of names) {
			const normalized = normalizeViewElementName(name);
			if (!normalized || FORBIDDEN_TAGS.has(normalized)) continue;
			if (this._additionalAllowedTags.has(normalized)) continue;
			this._additionalAllowedTags.add(normalized);
			changed = true;
		}
		if (changed) this._purifyConfig = null;
	}

	/**
	 * Treats explicitly configured non-standard tags as void elements.
	 *
	 * Their XML-style self-closing input is expanded before HTML parsing so the
	 * browser parser cannot swallow following siblings, then converted to an
	 * {@link EmptyElement} and serialized back with `/>`.
	 */
	allowCustomVoidElements(names: readonly string[]): void {
		for (const name of names) {
			const normalized = normalizeViewElementName(name);
			if (!normalized || VOID_ELEMENTS.has(normalized) || FORBIDDEN_TAGS.has(normalized)) continue;
			this._customVoidElements.add(normalized);
		}
		this.allowAdditionalElementNames([...this._customVoidElements]);
	}

	/**
	 * Protects explicitly matched, trusted source tokens as atomic editor objects.
	 *
	 * The match is encoded before HTML parsing and restored only during data
	 * serialization, so browser parsing, editing, undo, and redo cannot split or
	 * reinterpret comment-like/server-side tokens. Integrators must keep these
	 * patterns narrow because matched source is intentionally restored verbatim.
	 */
	protectContent(patterns: readonly RegExp[]): void {
		this._protectedContentPatterns = patterns
			.filter(pattern => pattern instanceof RegExp)
			.map(pattern => cloneGlobalRegExp(pattern));
		if (this._protectedContentPatterns.length === 0) return;
		this.allowAdditionalElementNames([PROTECTED_CONTENT_TAG]);
		this.allowDataAttributes(true);
	}

	/**
	 * Configures source-text filters that run before protection, sanitization,
	 * and conversion.
	 *
	 * Rules are cloned so stateful regular-expression cursors cannot leak between
	 * `setData`, paste, and other data-pipeline calls. The upper bound keeps an
	 * accidental integrator configuration from multiplying ingest work without
	 * limit.
	 */
	filterContent(rules: readonly HtmlContentFilterRule[]): void {
		this._contentFilterRules = rules
			.filter(rule => rule?.pattern instanceof RegExp)
			.slice(0, 100)
			.map(rule => ({
				pattern: cloneGlobalRegExp(rule.pattern),
				replacement: typeof rule.replacement === 'string' ? rule.replacement : '',
			}));
	}

	/** Whether source filtering requires callers to use the full data processor. */
	get hasContentFilters(): boolean {
		return this._contentFilterRules.length > 0;
	}

	/** Allows `data-*` attributes to reach feature-level sanitizers. */
	allowDataAttributes(enabled = true): void {
		if (this._allowAdditionalDataAttributes === enabled) return;
		this._allowAdditionalDataAttributes = enabled;
		this._purifyConfig = null;
	}

	toView(html: string): ViewDocumentFragment {
		const fragment = new ViewDocumentFragment();
		if (!html) return fragment;

		const filteredSource = applyContentFilters(html, this._contentFilterRules);
		const protectedSource = encodeProtectedContent(
			filteredSource,
			this._protectedContentPatterns,
			this._protectedContentValues,
		);
		const source = this._preserveHtmlComments ? encodeHtmlComments(protectedSource) : protectedSource;
		const domFragment = this._sanitizeToFragment(source);
		if (!domFragment) return fragment;

		for (let i = 0; i < domFragment.childNodes.length; i++) {
			const viewNode = this._domToView(domFragment.childNodes[i]!, null);
			if (viewNode) fragment._appendChild(viewNode);
		}
		return fragment;
	}

	toData(viewFragment: ViewDocumentFragment | ViewElement): string {
		if (viewFragment instanceof ViewDocumentFragment) {
			return decodeProtectedContent(this._writer.getHtml(viewFragment), this._protectedContentValues);
		}
		const parts: string[] = [];
		this._writer.writeElement(viewFragment, parts);
		return decodeProtectedContent(parts.join(''), this._protectedContentValues);
	}

	private _sanitizeToFragment(html: string): DocumentFragment | null {
		if (typeof DOMParser === 'undefined') {
			throw new Error('HtmlDataProcessor requires DOMParser (browser or DOM runtime)');
		}

		const purify = this._getPurify();
		const config = this._getPurifyConfig();
		const parseSafeHtml = preserveImageStyleHeightForFeatureConverters(
			this._neutralizeForbiddenSubresourceUrls(
				escapeNonMarkupLessThan(expandConfiguredCustomVoidElements(html, this._customVoidElements)),
			),
		);
		const wrappedHtml = `<div ${WRAPPER_ATTR}="true">${parseSafeHtml}</div>`;
		const sanitized = purify.sanitize(wrappedHtml, config);
		const sanitizedHtml = String(sanitized);
		const parser = new DOMParser();
		const doc = parser.parseFromString(`<body>${sanitizedHtml}</body>`, 'text/html');
		let domFragment = doc.createDocumentFragment();
		const body = doc.body;
		if (body) {
			while (body.firstChild) {
				domFragment.appendChild(body.firstChild);
			}
		}

		domFragment =
			this._tryShapePreservingXmlFragment(parser, wrappedHtml, sanitizedHtml, domFragment) ?? domFragment;
		this._stripForbiddenNodes(domFragment);
		return this._unwrapWrapper(domFragment);
	}

	private _tryShapePreservingXmlFragment(
		parser: DOMParser,
		sourceHtml: string,
		sanitizedHtml: string,
		htmlFragment: DocumentFragment,
	): DocumentFragment | null {
		if (
			!shouldUseShapePreservingXmlFragment(sourceHtml, sanitizedHtml, htmlFragment, this._additionalAllowedTags)
		) {
			return null;
		}

		const xmlDocument = parseShapePreservingXmlDocument(parser, sourceHtml);
		if (!xmlDocument) return null;
		const root = xmlDocument.documentElement;
		if (!root || root.tagName.toLowerCase() !== 'div' || root.getAttribute(WRAPPER_ATTR) !== 'true') {
			return null;
		}
		removeSyntheticNamespaceDeclarations(root);

		const fragment = xmlDocument.createDocumentFragment();
		fragment.appendChild(root);
		return fragment;
	}

	private _neutralizeForbiddenSubresourceUrls(html: string): string {
		const forbiddenSubresourceTag = this._allowIframeElements
			? /<\s*(frame|embed|object|link|base)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi
			: FORBIDDEN_SUBRESOURCE_TAG;
		return html.replace(forbiddenSubresourceTag, tag => tag.replace(FORBIDDEN_SUBRESOURCE_ATTR, ''));
	}

	private _getPurifyConfig(): DomPurifyConfig {
		if (!this._purifyConfig) {
			this._purifyConfig = {
				ALLOW_DATA_ATTR: (this._options.allowDataAttr ?? false) || this._allowAdditionalDataAttributes,
				// String + DOMParser is more reliable than RETURN_DOM_FRAGMENT in
				// happy-dom (preserves multiple root blocks; audit arch M6).
				RETURN_DOM_FRAGMENT: false,
				ADD_ATTR: this._preserveHtmlComments
					? [WRAPPER_ATTR, HTML_COMMENT_PLACEHOLDER_ATTR, ...DEFAULT_ALLOWED_DATA_ATTRS]
					: [WRAPPER_ATTR, ...DEFAULT_ALLOWED_DATA_ATTRS],
			};
			if (this._allowStyleElements) {
				this._purifyConfig.ADD_TAGS = ['style'];
			}
			if (this._additionalAllowedTags.size > 0) {
				this._purifyConfig.ADD_TAGS = [
					...new Set([
						...(Array.isArray(this._purifyConfig.ADD_TAGS) ? this._purifyConfig.ADD_TAGS : []),
						...this._additionalAllowedTags,
					]),
				];
			}
			if (this._allowIframeElements) {
				this._purifyConfig.ADD_TAGS = [
					...new Set([
						...(Array.isArray(this._purifyConfig.ADD_TAGS) ? this._purifyConfig.ADD_TAGS : []),
						'iframe',
					]),
				];
				this._purifyConfig.ADD_ATTR = [
					...new Set([
						...(Array.isArray(this._purifyConfig.ADD_ATTR) ? this._purifyConfig.ADD_ATTR : []),
						'src',
						'title',
						'allow',
						'allowfullscreen',
						'loading',
						'referrerpolicy',
						'sandbox',
						'width',
						'height',
					]),
				];
			}
			if (this._allowFormElements) {
				this._purifyConfig.ADD_TAGS = [
					...new Set([
						...(Array.isArray(this._purifyConfig.ADD_TAGS) ? this._purifyConfig.ADD_TAGS : []),
						'form',
					]),
				];
			}
			if (this._options.allowedTags) {
				this._purifyConfig.ALLOWED_TAGS = [
					...new Set([
						...this._options.allowedTags,
						...this._additionalAllowedTags,
						...(this._allowStyleElements ? ['style'] : []),
						...(this._allowIframeElements ? ['iframe'] : []),
						...(this._allowFormElements ? ['form'] : []),
					]),
				];
			}
			if (this._options.allowedAttributes) {
				this._purifyConfig.ALLOWED_ATTR = this._options.allowedAttributes;
			}
		}
		return this._purifyConfig;
	}

	private _unwrapWrapper(fragment: DocumentFragment): DocumentFragment {
		const doc = fragment.ownerDocument ?? globalThis.document;
		const output = doc.createDocumentFragment();
		const children: Node[] = [];
		for (let i = 0; i < fragment.childNodes.length; i++) {
			children.push(fragment.childNodes[i]!);
		}

		for (const child of children) {
			if (
				child.nodeType === Node.ELEMENT_NODE &&
				(child as Element).tagName.toLowerCase() === 'div' &&
				(child as Element).getAttribute(WRAPPER_ATTR) === 'true'
			) {
				const wrapper = child as Element;
				while (wrapper.firstChild) {
					output.appendChild(wrapper.firstChild);
				}
			} else {
				output.appendChild(child);
			}
		}
		return output;
	}

	private _stripForbiddenNodes(root: Node): void {
		const children: Node[] = [];
		for (let i = 0; i < root.childNodes.length; i++) {
			children.push(root.childNodes[i]!);
		}
		for (const child of children) {
			if (child.nodeType === Node.ELEMENT_NODE) {
				const el = child as Element;
				const tag = el.tagName.toLowerCase();
				if (FORBIDDEN_TAGS.has(tag)) {
					let preserveForbiddenElement = false;
					if (tag === 'iframe' && this._allowIframeElements) {
						// Keep the element but still sanitize its attributes below.
						preserveForbiddenElement = true;
					} else if (tag === 'form' && this._allowFormElements) {
						// Form submission is neutralized by the feature-owned editing view.
						preserveForbiddenElement = true;
					} else if (tag === 'style' && this._allowStyleElements) {
						const css = sanitizeStyleElementCss(el.textContent ?? '');
						if (css.trim()) {
							el.textContent = css;
							this._stripForbiddenNodes(child);
							continue;
						}
					}
					if (!preserveForbiddenElement) {
						el.parentNode?.removeChild(el);
						continue;
					}
				}
				for (const attr of Array.from(el.attributes)) {
					const name = attr.name.toLowerCase();
					if (name.startsWith('on') || name === 'srcdoc' || DANGEROUS_URL_VALUE_RE.test(attr.value)) {
						el.removeAttribute(attr.name);
						continue;
					}
					if (name === 'style') {
						const style = sanitizeStyleElementCss(attr.value).trim();
						if (style) {
							el.setAttribute(attr.name, style);
						} else {
							el.removeAttribute(attr.name);
						}
					}
				}
			}
			this._stripForbiddenNodes(child);
		}
	}

	private _getPurify(): { sanitize: (dirty: string, cfg?: DomPurifyConfig) => string | DocumentFragment } {
		if (this._purifyInstance) return this._purifyInstance;
		const global = globalThis as typeof globalThis & { window?: Window };
		if (global.window) {
			this._purifyInstance = DOMPurify(global.window);
		} else {
			this._purifyInstance = DOMPurify as unknown as {
				sanitize: (dirty: string, cfg?: DomPurifyConfig) => string | DocumentFragment;
			};
		}
		return this._purifyInstance;
	}

	private _domToView(domNode: Node, viewDoc: ViewDocument | null): import('../view/node.js').default | null {
		if (domNode.nodeType === Node.TEXT_NODE) {
			const data = domNode.textContent ?? '';
			if (data.length === 0) return null;
			return new ViewText(viewDoc, data);
		}

		if (domNode.nodeType !== Node.ELEMENT_NODE) return null;

		const el = domNode as HTMLElement;
		const rawName = el.tagName.toLowerCase();
		const normalizedName = normalizeViewElementName(rawName);
		const name = normalizedName && this._isAllowedViewElementName(normalizedName) ? normalizedName : 'span';

		const encodedComment = el.getAttribute(HTML_COMMENT_PLACEHOLDER_ATTR);
		if (encodedComment !== null) {
			const comment = new EmptyElement(viewDoc, HTML_COMMENT_VIEW);
			comment._setAttribute(HTML_COMMENT_DATA_ATTR, decodeHtmlCommentAttribute(encodedComment));
			return comment;
		}

		if (this._isRawElement(name)) {
			const raw = new RawElement(viewDoc, name);
			raw._domValue = el.cloneNode(true);
			return raw;
		}

		const viewEl = this._createViewElement(el, name, viewDoc);

		for (let i = 0; i < el.attributes.length; i++) {
			const attr = el.attributes[i]!;
			viewEl._setAttribute(attr.name, attr.value);
		}

		if (this._fillerType === 'marked' && name === 'br' && !el.hasAttribute('data-editor-clone-filler')) {
			viewEl._setAttribute('data-editor-clone-filler', 'true');
		}

		if (!(viewEl instanceof EmptyElement)) {
			const childNodes = getElementChildNodesForViewConversion(el);
			for (let i = 0; i < childNodes.length; i++) {
				if (isTerminalNbspAfterBr(childNodes[i]!)) continue;
				const viewChild = this._domToView(childNodes[i]!, viewDoc);
				if (viewChild) viewEl._appendChild(viewChild);
			}
		}

		return viewEl;
	}

	private _createViewElement(domEl: HTMLElement, name: string, viewDoc: ViewDocument | null): ViewElement {
		if (domEl.hasAttribute('contenteditable')) {
			return new EditableElement(viewDoc, name);
		}
		if (VOID_ELEMENTS.has(name) || this._customVoidElements.has(name)) {
			return new EmptyElement(viewDoc, name);
		}
		return new ContainerElement(viewDoc, name);
	}

	private _isRawElement(name: string): boolean {
		return this._rawMatchers.some(m => m(name));
	}

	private _isAllowedViewElementName(name: string): boolean {
		return (
			!FORBIDDEN_TAGS.has(name) ||
			(name === 'style' && this._allowStyleElements) ||
			(name === 'iframe' && this._allowIframeElements) ||
			(name === 'form' && this._allowFormElements)
		);
	}
}

const SELF_CLOSING_HTML_ELEMENT = /<\s*([a-zA-Z][\w:-]*)(\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\/\s*>/g;
const PROTECTED_CONTENT_ELEMENT =
	/<editor-protected\b[^>]*\bdata-editor-clone-protected=(["'])(.*?)\1[^>]*(?:\/\s*>|>[\s\S]*?<\/editor-protected\s*>)/gi;

interface ProtectedMatch {
	readonly start: number;
	readonly end: number;
	readonly value: string;
}

function cloneGlobalRegExp(pattern: RegExp): RegExp {
	const flags = [...new Set(`${pattern.flags.replace(/[gy]/g, '')}g`)].join('');
	return new RegExp(pattern.source, flags);
}

function applyContentFilters(
	source: string,
	rules: ReadonlyArray<{ readonly pattern: RegExp; readonly replacement: string }>,
): string {
	let filtered = source;
	for (const rule of rules) {
		rule.pattern.lastIndex = 0;
		filtered = filtered.replace(rule.pattern, rule.replacement);
	}
	return filtered;
}

function encodeProtectedContent(html: string, patterns: readonly RegExp[], knownValues: Set<string>): string {
	if (patterns.length === 0) return html;
	const matches: ProtectedMatch[] = [];
	for (const pattern of patterns) {
		pattern.lastIndex = 0;
		for (const match of html.matchAll(pattern)) {
			const value = match[0] ?? '';
			const start = match.index;
			if (!value || start === undefined) continue;
			matches.push({ start, end: start + value.length, value });
		}
	}
	if (matches.length === 0) return html;

	matches.sort((left, right) => left.start - right.start || right.end - left.end);
	const selected: ProtectedMatch[] = [];
	let coveredUntil = -1;
	for (const match of matches) {
		if (match.start < coveredUntil) continue;
		selected.push(match);
		coveredUntil = match.end;
	}

	const parts: string[] = [];
	let offset = 0;
	for (const match of selected) {
		parts.push(html.slice(offset, match.start));
		const encodedValue = encodeURIComponent(match.value);
		knownValues.add(encodedValue);
		parts.push(
			`<${PROTECTED_CONTENT_TAG} ${PROTECTED_CONTENT_ATTR}="${encodedValue}">` +
				`${escapeProtectedContentLabel(match.value)}</${PROTECTED_CONTENT_TAG}>`,
		);
		offset = match.end;
	}
	parts.push(html.slice(offset));
	return parts.join('');
}

function decodeProtectedContent(html: string, knownValues: ReadonlySet<string>): string {
	return html.replace(PROTECTED_CONTENT_ELEMENT, (match, _quote: string, encoded: string) => {
		if (!knownValues.has(encoded)) return match;
		try {
			return decodeURIComponent(encoded);
		} catch {
			return match;
		}
	});
}

function escapeProtectedContentLabel(value: string): string {
	return value.replace(/[&<>\u00A0]/g, character => {
		return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\u00A0': '&nbsp;' }[character]!;
	});
}

function expandConfiguredCustomVoidElements(html: string, customVoidElements: ReadonlySet<string>): string {
	if (customVoidElements.size === 0) return html;
	return html.replace(SELF_CLOSING_HTML_ELEMENT, (match, rawName: string, attributes = '') => {
		const name = rawName.toLowerCase();
		if (!customVoidElements.has(name)) return match;
		return `<${name}${attributes}></${name}>`;
	});
}

function getElementChildNodesForViewConversion(element: Element): NodeListOf<ChildNode> | NodeList {
	if (element.tagName.toLowerCase() !== 'template') {
		return element.childNodes;
	}

	const content = (element as HTMLTemplateElement).content;
	return content?.childNodes ?? element.childNodes;
}

function isTerminalNbspAfterBr(node: Node): boolean {
	if (node.nodeType !== Node.TEXT_NODE) return false;
	if (node.textContent !== '\u00A0') return false;
	if (nextSignificantSibling(node)) return false;

	const previous = previousSignificantSibling(node);
	return previous?.nodeType === Node.ELEMENT_NODE && (previous as Element).tagName.toLowerCase() === 'br';
}

function previousSignificantSibling(node: Node): Node | null {
	let current = node.previousSibling;
	while (current) {
		if (current.nodeType !== Node.TEXT_NODE || current.textContent !== '') return current;
		current = current.previousSibling;
	}
	return null;
}

function nextSignificantSibling(node: Node): Node | null {
	let current = node.nextSibling;
	while (current) {
		if (current.nodeType !== Node.TEXT_NODE || current.textContent !== '') return current;
		current = current.nextSibling;
	}
	return null;
}

function sanitizeStyleElementCss(css: string): string {
	return stripCssComments(css)
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<\/style\b[\s\S]*?>/gi, '')
		.replace(/@import\b[^;]*(?:;|$)/gi, '')
		.replace(/expression\s*\([^)]*\)/gi, '')
		.replace(/url\s*\(\s*(['"]?)\s*(?:javascript|vbscript|data:text\/html)\s*:[\s\S]*?\1\s*\)/gi, '');
}

function preserveImageStyleHeightForFeatureConverters(html: string): string {
	return html.replace(/<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi, tag => {
		const style = readHtmlTagAttribute(tag, 'style');
		if (!style) return tag;
		const attrs: string[] = [];
		if (!/\sdata-editor-clone-style-width\s*=/i.test(tag)) {
			const width = readCssLengthDeclaration(style, 'width');
			if (width) attrs.push(`data-editor-clone-style-width="${escapeHtmlAttribute(width)}"`);
		}
		if (!/\sdata-editor-clone-style-height\s*=/i.test(tag)) {
			const height = readCssLengthDeclaration(style, 'height');
			if (height) attrs.push(`data-editor-clone-style-height="${escapeHtmlAttribute(height)}"`);
		}
		if (attrs.length === 0) return tag;
		return tag.replace(/<img\b/i, `<img ${attrs.join(' ')}`);
	});
}

function readHtmlTagAttribute(tag: string, name: string): string | null {
	const pattern = new RegExp(
		'\\s' + escapeRegExp(name) + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'=<>`]+))',
		'i',
	);
	const match = pattern.exec(tag);
	return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

function readCssLengthDeclaration(style: string, property: string): string | null {
	for (const declaration of style.split(';')) {
		const separator = declaration.indexOf(':');
		if (separator < 0) continue;
		const name = declaration.slice(0, separator).trim().toLowerCase();
		if (name !== property) continue;
		const value = declaration.slice(separator + 1).trim();
		const match = /^(\d+(?:\.\d+)?)(px|%)$/i.exec(value);
		if (!match) {
			const unitLessPixelValue = /^(\d+(?:\.\d+)?)$/.exec(value);
			return unitLessPixelValue ? `${unitLessPixelValue[1]}px` : null;
		}
		return `${match[1]}${match[2]!.toLowerCase()}`;
	}
	return null;
}

function escapeHtmlAttribute(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeNonMarkupLessThan(html: string): string {
	return html.replace(/<(?!\/?[A-Za-z][A-Za-z0-9:_-]*(?=[\s/>])|!--|!\[CDATA\[|!doctype\b|\?)/gi, '&lt;');
}

function shouldUseShapePreservingXmlFragment(
	sourceHtml: string,
	sanitizedHtml: string,
	htmlFragment: DocumentFragment,
	additionalAllowedTags: ReadonlySet<string>,
): boolean {
	const sourceTags = extractStartTagNames(sourceHtml);
	if (!sourceTags.some(tag => shouldTryShapePreservingTag(tag, additionalAllowedTags))) return false;
	if (
		sourceTags.some(tag => tag === 'table') &&
		sourceTags.some(tag => isTemplateLikeCustomTag(tag, additionalAllowedTags))
	) {
		return true;
	}

	const sanitizedTags = new Set(extractStartTagNames(sanitizedHtml));
	const parsedTags = collectElementTagNames(htmlFragment);
	return sourceTags.some(tag => {
		if (!shouldTryShapePreservingTag(tag, additionalAllowedTags)) return false;
		if (HTML_PARSER_SHAPE_SENSITIVE_TAGS.has(tag)) return !sanitizedTags.has(tag) || !parsedTags.has(tag);
		return !sanitizedTags.has(tag) || !parsedTags.has(tag);
	});
}

function shouldTryShapePreservingTag(tag: string, additionalAllowedTags: ReadonlySet<string>): boolean {
	if (HTML_PARSER_SHAPE_SENSITIVE_TAGS.has(tag)) return true;
	return isTemplateLikeCustomTag(tag, additionalAllowedTags);
}

function isTemplateLikeCustomTag(tag: string, additionalAllowedTags: ReadonlySet<string>): boolean {
	if (!/[:_-]/.test(tag)) return false;
	return additionalAllowedTags.has(tag) || /^(?:ftl-[a-z0-9_-]+|[a-z][a-z0-9]*-[a-z0-9][\w:-]*)$/.test(tag);
}

function parseShapePreservingXmlDocument(parser: DOMParser, html: string): XMLDocument | Document | null {
	const withSyntheticNamespaces = addSyntheticNamespaceDeclarations(html);
	if (withSyntheticNamespaces !== html) {
		const retriedDocument = parser.parseFromString(withSyntheticNamespaces, 'application/xhtml+xml');
		if (!retriedDocument.querySelector('parsererror')) return retriedDocument;
	}

	const document = parser.parseFromString(html, 'application/xhtml+xml');
	if (document.querySelector('parsererror')) return null;
	return document;
}

function addSyntheticNamespaceDeclarations(html: string): string {
	const prefixes = extractTagPrefixes(html).filter(prefix => !hasExplicitNamespaceDeclaration(html, prefix));
	if (prefixes.length === 0) return html;

	const declarations = prefixes.map(prefix => ` xmlns:${prefix}="${SYNTHETIC_XMLNS_URI_PREFIX}${prefix}"`).join('');
	return html.replace(/<\s*([a-zA-Z][\w:-]*)([^>]*)>/, (_match, tagName: string, rest: string) => {
		return `<${tagName}${declarations}${rest}>`;
	});
}

function extractTagPrefixes(html: string): string[] {
	const prefixes = new Set<string>();
	const tagRe = /<\s*([a-zA-Z][\w.-]*):[a-zA-Z][\w.:-]*/g;
	for (const match of html.matchAll(tagRe)) {
		const prefix = (match[1] ?? '').toLowerCase();
		if (!prefix || prefix === 'xml' || prefix === 'xmlns') continue;
		prefixes.add(prefix);
	}
	return [...prefixes];
}

function hasExplicitNamespaceDeclaration(html: string, prefix: string): boolean {
	return new RegExp(`\\sxmlns:${escapeRegExp(prefix)}\\s*=`, 'i').test(html);
}

function removeSyntheticNamespaceDeclarations(root: Element): void {
	for (const element of [root, ...root.querySelectorAll('*')]) {
		for (const attribute of [...element.attributes]) {
			if (
				attribute.name.toLowerCase().startsWith('xmlns:') &&
				attribute.value.startsWith(SYNTHETIC_XMLNS_URI_PREFIX)
			) {
				element.removeAttribute(attribute.name);
			}
		}
	}
}

function extractStartTagNames(html: string): string[] {
	const names: string[] = [];
	const tagRe = /<\s*([a-zA-Z][\w:-]*)\b/g;
	for (const match of html.matchAll(tagRe)) {
		names.push((match[1] ?? '').toLowerCase());
	}
	return names;
}

function collectElementTagNames(root: Node): Set<string> {
	const names = new Set<string>();
	const visit = (node: Node): void => {
		if (node.nodeType === Node.ELEMENT_NODE) {
			names.add((node as Element).tagName.toLowerCase());
		}
		const childNodes =
			node.nodeType === Node.ELEMENT_NODE
				? getElementChildNodesForViewConversion(node as Element)
				: node.childNodes;
		for (let i = 0; i < childNodes.length; i++) {
			visit(childNodes[i]!);
		}
	};
	visit(root);
	return names;
}

function normalizeViewElementName(name: string): string | null {
	const normalized = name
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9:_-]+/g, '');
	if (!/^[a-z][a-z0-9:_-]*$/.test(normalized)) return null;
	return normalized;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
