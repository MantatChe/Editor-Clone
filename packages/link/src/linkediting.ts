// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import type { EmitterEventInfo } from '@editor-clone/utils';
import { isUnsafeCssValue, priorities } from '@editor-clone/utils';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { LINK_ATTR_PRIORITY, LINK_HREF, LINK_HTML_ATTRIBUTES, LINK_TARGET } from './constants.js';

import LinkCommand from './linkcommand.js';
import UnlinkCommand from './unlinkcommand.js';
import {
	computeLinkRuntimeAttributes,
	readLinkDecorators,
	type LinkDecoratorSet,
} from './decorators/linkdecoratorconfig.js';
import { normalizeAllowedLinkProtocols, normalizeLinkHref } from './linkutils.js';
import { applyLinkHrefToChildren } from './upcasthelpers.js';

interface LinkDowncastData {
	readonly item: unknown;
	readonly key?: string;
	readonly newValue?: unknown;
}

interface LinkDowncastApi {
	readonly consumable: { consume(item: unknown, type: string): boolean };
	readonly writer: view.DowncastWriter;
	readonly mapper: {
		toViewText(text: model.Text): view.ViewText | null | undefined;
		toViewElement(element: model.Element): view.ViewElement | null | undefined;
	};
}

const GHS_HTML_OBJECT_MODEL = 'htmlObject';

/** Registers link schema, safe upcast/downcast, and link/unlink commands. */
export default class LinkEditing extends Plugin {
	static override readonly pluginName = 'LinkEditing';
	static override readonly requires = [ParagraphEditing];

	private _decorators: LinkDecoratorSet | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			link: {
				decorators: undefined,
				addTargetToExternalLinks: undefined,
				allowedProtocols: undefined,
				safeUrlProtocols: undefined,
				queryParameters: undefined,
				relativeUrls: undefined,
				documentBaseUrl: undefined,
				list: undefined,
				upload: undefined,
			},
			autolink: {
				autoLinkableUrlProtocols: undefined,
				typingDebounce: 400,
			},
		});

		this._decorators = readLinkDecorators(editor);
		const allowedProtocols = normalizeAllowedLinkProtocols(
			editor.config.get('link.allowedProtocols'),
			editor.config.get('link.safeUrlProtocols'),
			editor.config.get('autolink.autoLinkableUrlProtocols'),
		);

		editor.model.schema.extend('$text', { allowAttributes: LINK_HREF });
		editor.model.schema.extend('$text', { allowAttributes: LINK_HTML_ATTRIBUTES });
		editor.model.schema.extend('$text', { allowAttributes: LINK_TARGET });
		editor.model.schema.setAttributeProperties(LINK_HREF, { copyOnEnter: false });
		editor.model.schema.setAttributeProperties(LINK_HTML_ATTRIBUTES, { copyOnEnter: false });
		editor.model.schema.setAttributeProperties(LINK_TARGET, { copyOnEnter: false });
		for (const decorator of this._decorators.manual) {
			editor.model.schema.extend('$text', { allowAttributes: decorator.modelAttribute });
			editor.model.schema.setAttributeProperties(decorator.modelAttribute, { copyOnEnter: false });
		}

		this._registerUpcast(this._decorators, allowedProtocols);
		this._registerDowncast('dataDowncast', this._decorators, allowedProtocols);
		this._registerDowncast('editingDowncast', this._decorators, allowedProtocols);
		this._registerReadOnlyLinkActivation(allowedProtocols);

		editor.addCommand(
			'link',
			new LinkCommand(this._decorators, allowedProtocols, {
				relativeUrls: editor.config.get('link.relativeUrls') === true,
				documentBaseUrl: editor.config.get('link.documentBaseUrl') as string | undefined,
			}),
		);
		editor.addCommand('unlink', new UnlinkCommand(this._decorators));
	}

	override afterInit(): void {
		this._extendLinkSchemaToGhsHtmlObjects();
	}

	get decorators(): LinkDecoratorSet {
		if (!this._decorators) throw new Error('LinkEditing not initialized');
		return this._decorators;
	}

	private _extendLinkSchemaToGhsHtmlObjects(): void {
		const schema = this.editor.model.schema;
		if (!schema.isRegistered(GHS_HTML_OBJECT_MODEL)) return;
		const linkAttributes = [LINK_HREF, LINK_HTML_ATTRIBUTES, LINK_TARGET];
		for (const decorator of this.decorators.manual) {
			linkAttributes.push(decorator.modelAttribute);
		}
		schema.extend(GHS_HTML_OBJECT_MODEL, { allowAttributes: linkAttributes });
	}

	private _registerUpcast(decorators: LinkDecoratorSet, allowedProtocols: readonly string[]): void {
		this.editor.conversion.upcast.onElement(
			'a',
			({ element, consumable, children }) => {
				if (containsEmbeddedSvg(element)) return null;
				if (containsFigureContent(element)) return null;
				const rawHref = element.getAttribute('href');
				const href = normalizeLinkHref(rawHref, { allowedProtocols });
				if (!href) return null;
				if (!consumable.consume(element, 'name')) return null;

				const manual: Record<string, boolean> = {};
				for (const decorator of decorators.manual) {
					manual[decorator.id] =
						viewElementMatchesAttributes(element, decorator.attributes) || decorator.defaultValue;
				}
				const target = normalizeLinkTarget(element.getAttribute('target'));
				const preservedTarget =
					target && !linkTargetRepresentedByDecorators(href, target, decorators, manual) ? target : null;
				const htmlAttributes = readAllowedGhsLinkAttributes(
					element,
					this.editor.config.get('generalHtmlSupport'),
				);

				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(
						applyLinkHrefToChildren(
							children.slice(),
							href,
							decorators,
							manual,
							{
								...(preservedTarget ? { [LINK_TARGET]: preservedTarget } : {}),
								...(Object.keys(htmlAttributes).length ? { [LINK_HTML_ATTRIBUTES]: htmlAttributes } : {}),
							},
						),
					),
				};
			},
			priorities.high,
		);
	}

	private _registerDowncast(
		pipeline: 'dataDowncast' | 'editingDowncast',
		decorators: LinkDecoratorSet,
		allowedProtocols: readonly string[],
	): void {
		this.editor.conversion[pipeline].onAttribute(
			LINK_HREF,
			(info, data, api) => this._downcastLinkHref(info, data, api, decorators, allowedProtocols),
			priorities.high,
		);
		this.editor.conversion[pipeline].onAttribute(
			LINK_TARGET,
			(_info, data, api) => this._refreshLinkDecoratorAttribute(data, api, decorators),
			priorities.high,
		);
		this.editor.conversion[pipeline].onAttribute(
			LINK_HTML_ATTRIBUTES,
			(_info, data, api) => this._refreshLinkDecoratorAttribute(data, api, decorators),
			priorities.high,
		);

		for (const decorator of decorators.manual) {
			this.editor.conversion[pipeline].onAttribute(
				decorator.modelAttribute,
				(_info, data, api) => this._refreshLinkDecoratorAttribute(data, api, decorators),
				priorities.high,
			);
		}
	}

	private _downcastLinkHref(
		_info: EmitterEventInfo,
		data: LinkDowncastData,
		api: LinkDowncastApi,
		decorators: LinkDecoratorSet,
		allowedProtocols: readonly string[],
	): void {
		const item = data.item;
		if (!(item instanceof model.Text) && !(item instanceof model.Element)) return;

		const viewNode = item instanceof model.Text ? api.mapper.toViewText(item) : api.mapper.toViewElement(item);
		if (!viewNode?.parent) return;
		if (!api.consumable.consume(item, `attribute:${LINK_HREF}`)) return;

		const href =
			typeof data.newValue === 'string' ? normalizeLinkHref(data.newValue, { allowedProtocols }) : null;
		if (!href) {
			this._unwrapLinkAncestor(viewNode, api.writer);
			return;
		}

		const existing = this._findLinkAncestor(viewNode);
		const attrs = this._linkAttributesForItem(href, decorators, item);
		if (existing) {
			this._syncViewLinkAttributes(existing, attrs, api.writer);
			return;
		}

		const target = this._findTopFormattingTarget(viewNode);
		const range = api.writer.createRange(
			api.writer.createPositionBefore(target),
			api.writer.createPositionAfter(target),
		);
		api.writer.wrap(range, api.writer.createAttributeElement('a', LINK_ATTR_PRIORITY, attrs));
	}

	private _refreshLinkDecoratorAttribute(
		data: LinkDowncastData,
		api: LinkDowncastApi,
		decorators: LinkDecoratorSet,
	): void {
		const item = data.item;
		if (!(item instanceof model.Text) && !(item instanceof model.Element)) return;
		const href = item.getAttribute(LINK_HREF);
		if (typeof href !== 'string') return;
		const viewNode = item instanceof model.Text ? api.mapper.toViewText(item) : api.mapper.toViewElement(item);
		if (!viewNode?.parent) return;
		if (data.key && !api.consumable.consume(item, `attribute:${data.key}`)) return;
		const link = this._findLinkAncestor(viewNode);
		if (!link) return;
		this._syncViewLinkAttributes(link, this._linkAttributesForItem(href, decorators, item), api.writer);
	}

	private _linkAttributesForItem(
		href: string,
		decorators: LinkDecoratorSet,
		item: model.Text | model.Element,
	): Record<string, string> {
		const runtime = computeLinkRuntimeAttributes(href, decorators, item.getAttributes());
		const attrs: Record<string, string> = {
			href,
			...runtime.view,
		};
		const target = normalizeLinkTarget(item.getAttribute(LINK_TARGET));
		const manualDecoratorOwnsTarget = decorators.manual.some(
			decorator => runtime.manualSelection[decorator.id] === true && normalizeLinkTarget(decorator.attributes.target),
		);
		if (target && !manualDecoratorOwnsTarget) {
			attrs.target = target;
		}
		mergePreservedLinkAttributes(attrs, item.getAttribute(LINK_HTML_ATTRIBUTES));
		const effectiveTarget = normalizeLinkTarget(attrs.target);
		if (effectiveTarget === '_blank') {
			attrs.rel = mergeTokenAttribute(attrs.rel ?? '', 'noopener noreferrer');
		} else if (effectiveTarget && !manualDecoratorOwnsTarget) {
			delete attrs.rel;
		}
		return attrs;
	}

	private _syncViewLinkAttributes(
		link: view.AttributeElement,
		attrs: Record<string, string>,
		writer: view.DowncastWriter,
	): void {
		writer.updateAttributeElementAttributes(link, attrs);
	}

	private _findLinkAncestor(node: view.ViewNode): view.AttributeElement | null {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'a') return parent;
			parent = 'parent' in parent ? parent.parent : null;
		}
		return null;
	}

	private _unwrapLinkAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		const link = this._findLinkAncestor(node);
		if (!link) return;
		const range = writer.createRange(
			writer.createPositionAt(link, 0),
			writer.createPositionAt(link, link.maxOffset),
		);
		writer.unwrap(range, link);
	}

	private _findTopFormattingTarget(viewNode: view.ViewNode): view.ViewNode {
		let target: view.ViewNode = viewNode;
		let parent = viewNode.parent;
		while (parent instanceof view.AttributeElement && parent.name !== 'a' && parent.parent) {
			target = parent;
			parent = parent.parent;
		}
		return target;
	}

	private _registerReadOnlyLinkActivation(allowedProtocols: readonly string[]): void {
		const activate = (link: HTMLAnchorElement): void => {
			const href = normalizeLinkHref(link.getAttribute('href') ?? link.href, { allowedProtocols });
			if (!href || !isReadOnlyNavigableHref(href)) return;

			const target = link.getAttribute('target') || undefined;
			const features = target === '_blank' ? 'noopener,noreferrer' : undefined;
			const open = (globalThis as typeof globalThis & { open?: Window['open'] }).open;
			open?.(href, target, features);
		};

		this.listenTo(
			this.editor.editing.view,
			'keydown',
			(info, ...args) => {
				if (!this.editor.isReadOnly) return;
				const event = args[0] as KeyboardEvent;
				if (event.key !== 'Enter') return;
				if (event.defaultPrevented || event.isComposing || this.editor.editing.view.isComposing) return;

				const link = closestLinkElement(event.target);
				if (!link) return;

				event.preventDefault();
				info.stop();
				activate(link);
			},
			{ priority: priorities.high },
		);
		this.listenTo(
			this.editor.editing.view,
			'click',
			(info, ...args) => {
				if (!this.editor.isReadOnly) return;
				const event = args[0] as MouseEvent;
				if (event.defaultPrevented) return;
				if (typeof event.button === 'number' && event.button !== 0) return;

				const link = closestLinkElement(event.target);
				if (!link) return;

				event.preventDefault();
				info.stop();
				activate(link);
			},
			{ priority: priorities.high },
		);
	}
}

function containsFigureContent(element: view.ViewElement): boolean {
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === 'figure') return true;
		if (containsFigureContent(child)) return true;
	}
	return false;
}

function containsEmbeddedSvg(element: view.ViewElement): boolean {
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === 'svg' || child.name === 'use') return true;
		if (containsEmbeddedSvg(child)) return true;
	}
	return false;
}

function closestLinkElement(target: EventTarget | null): HTMLAnchorElement | null {
	if (typeof Element === 'undefined' || typeof HTMLAnchorElement === 'undefined') return null;
	if (!(target instanceof Element)) return null;
	const link = target.closest('a[href]');
	return link instanceof HTMLAnchorElement ? link : null;
}

function isReadOnlyNavigableHref(href: string): boolean {
	return href.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(href);
}

function normalizeLinkTarget(value: unknown): '_blank' | '_self' | '_parent' | '_top' | null {
	if (typeof value !== 'string') return null;
	const target = value.trim().toLowerCase();
	return target === '_blank' || target === '_self' || target === '_parent' || target === '_top' ? target : null;
}

function linkTargetRepresentedByDecorators(
	href: string,
	target: '_blank' | '_self' | '_parent' | '_top',
	decorators: LinkDecoratorSet,
	manualSelection: Record<string, boolean>,
): boolean {
	for (const decorator of decorators.manual) {
		if (manualSelection[decorator.id] !== true) continue;
		if (normalizeLinkTarget(decorator.attributes.target) === target) return true;
	}

	for (const decorator of decorators.automatic) {
		if (normalizeLinkTarget(decorator.attributes.target) !== target) continue;
		try {
			if (decorator.callback(href) === true) return true;
		} catch {
			// Ignore invalid external callbacks during upcast normalization.
		}
	}

	return false;
}

interface LinkGhsAllowRule {
	readonly name: string | RegExp;
	readonly attributes?: true | readonly string[] | Readonly<Record<string, true | string | RegExp | readonly string[]>>;
	readonly classes?: true | readonly string[];
	readonly styles?: true | Readonly<Record<string, string | true>>;
}

interface LinkGhsConfig {
	readonly allow?: readonly LinkGhsAllowRule[];
	readonly disallow?: readonly LinkGhsAllowRule[];
}

function readAllowedGhsLinkAttributes(element: view.ViewElement, rawConfig: unknown): Record<string, string> {
	const rule = findAllowedGhsRuleForLink(rawConfig);
	if (!rule) return {};

	const out: Record<string, string> = {};
	const classAttr = element.getAttribute('class');
	const classValue = filterGhsClassAttribute(classAttr, rule);
	if (classValue) out.class = classValue;

	const styleAttr = element.getAttribute('style');
	const styleValue = filterGhsStyleAttribute(styleAttr, rule);
	if (styleValue) out.style = styleValue;

	const policy = normalizeGhsAttributePolicy(rule.attributes);
	for (const [rawName, rawValue] of element.getAttributes()) {
		const name = rawName.toLowerCase();
		if (name === 'href' || name === 'target' || name === 'class' || name === 'style') continue;
		if (name.startsWith('on') || !SAFE_LINK_HTML_ATTRIBUTE_NAME_RE.test(rawName)) continue;
		if (!isGhsAttributeAllowed(rawName, rawValue, policy)) continue;
		if (SAFE_LINK_URL_ATTRIBUTE_RE.test(name) && DANGEROUS_LINK_URL_RE.test(rawValue)) continue;
		out[rawName] = rawValue;
	}

	return out;
}

function findAllowedGhsRuleForLink(rawConfig: unknown): LinkGhsAllowRule | null {
	if (!rawConfig || typeof rawConfig !== 'object') return null;
	const config = rawConfig as LinkGhsConfig;
	const disallow = Array.isArray(config.disallow) ? config.disallow : [];
	if (disallow.some(rule => ghsRuleNameMatches(rule.name, 'a'))) return null;
	const allow = Array.isArray(config.allow) ? config.allow : [];
	return allow.find(rule => ghsRuleNameMatches(rule.name, 'a')) ?? null;
}

function ghsRuleNameMatches(pattern: string | RegExp, viewName: string): boolean {
	if (pattern instanceof RegExp) {
		pattern.lastIndex = 0;
		return pattern.test(viewName);
	}
	return pattern === viewName;
}

function filterGhsClassAttribute(value: string | undefined, rule: LinkGhsAllowRule): string | null {
	if (!value) return null;
	if (rule.classes !== true && !Array.isArray(rule.classes)) return null;
	const allowed = rule.classes === true ? null : new Set(rule.classes);
	const tokens = value
		.split(/\s+/)
		.map(token => token.trim())
		.filter(token => token && SAFE_LINK_CLASS_TOKEN_RE.test(token) && (!allowed || allowed.has(token)));
	return tokens.length ? [...new Set(tokens)].join(' ') : null;
}

function filterGhsStyleAttribute(value: string | undefined, rule: LinkGhsAllowRule): string | null {
	if (!value) return null;
	if (rule.styles !== true && (!rule.styles || typeof rule.styles !== 'object')) return null;
	const declarations = new Map<string, string>();
	const allowedStyles = rule.styles === true ? null : rule.styles;
	for (const [key, styleValue] of parseStyleAttribute(value)) {
		if (!SAFE_LINK_STYLE_NAME_RE.test(key)) continue;
		if (isUnsafeCssValue(styleValue)) continue;
		if (allowedStyles) {
			const allowed = allowedStyles[key];
			if (allowed !== true && allowed !== styleValue) continue;
		}
		declarations.set(key, styleValue);
	}
	return declarations.size ? serializeStyleAttribute(declarations) : null;
}

interface GhsAttributePolicy {
	readonly allowAll: boolean;
	readonly names: ReadonlySet<string>;
	readonly matchers: Readonly<Record<string, true | string | RegExp | readonly string[]>>;
}

function normalizeGhsAttributePolicy(attributes: LinkGhsAllowRule['attributes']): GhsAttributePolicy {
	if (attributes === true) return { allowAll: true, names: new Set(), matchers: {} };
	if (Array.isArray(attributes)) return { allowAll: false, names: new Set(attributes), matchers: {} };
	if (attributes && typeof attributes === 'object' && !Array.isArray(attributes)) {
		return {
			allowAll: false,
			names: new Set(),
			matchers: attributes as Readonly<Record<string, true | string | RegExp | readonly string[]>>,
		};
	}
	return { allowAll: false, names: new Set(), matchers: {} };
}

function isGhsAttributeAllowed(name: string, value: string, policy: GhsAttributePolicy): boolean {
	if (policy.allowAll || policy.names.has(name) || policy.names.has(name.toLowerCase())) return true;
	const matcher = policy.matchers[name] ?? policy.matchers[name.toLowerCase()];
	if (matcher === undefined) return false;
	if (matcher === true) return true;
	if (typeof matcher === 'string') return matcher === value;
	if (matcher instanceof RegExp) {
		matcher.lastIndex = 0;
		return matcher.test(value);
	}
	return Array.isArray(matcher) ? matcher.includes(value) : false;
}

function mergePreservedLinkAttributes(target: Record<string, string>, raw: unknown): void {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
	for (const [key, rawValue] of Object.entries(raw)) {
		const name = key.toLowerCase();
		if (name === 'href' || name === 'target') continue;
		const value = typeof rawValue === 'string' ? rawValue : String(rawValue ?? '').trim();
		if (!value) continue;
		if (name === 'class') {
			target.class = target.class ? mergeTokenAttribute(target.class, value) : value;
		} else if (name === 'style') {
			target.style = target.style ? mergeStyleAttribute(target.style, value) : value;
		} else if (name === 'rel' && target.rel) {
			target.rel = mergeTokenAttribute(target.rel, value);
		} else if (!(key in target)) {
			target[key] = value;
		}
	}
}

function viewElementMatchesAttributes(element: view.ViewElement, attributes: Record<string, string>): boolean {
	const entries = Object.entries(attributes);
	if (!entries.length) return false;
	return entries.every(([key, expected]) => viewAttributeMatches(element.getAttribute(key), expected, key));
}

function viewAttributeMatches(actual: string | undefined, expected: string, key: string): boolean {
	if (!actual) return false;
	if (key === 'class' || key === 'rel') return includesAllTokens(actual, expected);
	if (key === 'style') return includesAllStyleDeclarations(actual, expected);
	return actual === expected;
}

function includesAllTokens(actual: string, expected: string): boolean {
	const actualTokens = new Set(actual.split(/\s+/).filter(Boolean));
	return expected.split(/\s+/).filter(Boolean).every(token => actualTokens.has(token));
}

function mergeTokenAttribute(left: string, right: string): string {
	return [...new Set(`${left} ${right}`.split(/\s+/).filter(Boolean))].join(' ');
}

function includesAllStyleDeclarations(actual: string, expected: string): boolean {
	const actualDeclarations = parseStyleAttribute(actual);
	const expectedDeclarations = parseStyleAttribute(expected);
	if (expectedDeclarations.size === 0) return false;
	for (const [key, value] of expectedDeclarations) {
		if (actualDeclarations.get(key) !== value) return false;
	}
	return true;
}

function parseStyleAttribute(style: string): Map<string, string> {
	const declarations = new Map<string, string>();
	for (const part of style.split(';')) {
		const index = part.indexOf(':');
		if (index <= 0) continue;
		const key = part.slice(0, index).trim().toLowerCase();
		const value = part.slice(index + 1).trim();
		if (key && value) declarations.set(key, value);
	}
	return declarations;
}

function mergeStyleAttribute(left: string, right: string): string {
	return serializeStyleAttribute(new Map([...parseStyleAttribute(left), ...parseStyleAttribute(right)]));
}

function serializeStyleAttribute(declarations: Map<string, string>): string {
	return [...declarations.entries()].map(([key, value]) => `${key}: ${value}`).join('; ');
}

const SAFE_LINK_CLASS_TOKEN_RE = /^[A-Za-z_][A-Za-z0-9_-]{0,127}$/u;
const SAFE_LINK_HTML_ATTRIBUTE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.:-]*$/u;
const SAFE_LINK_STYLE_NAME_RE = /^(?:--)?[a-z][a-z0-9-]{0,63}$/i;
const SAFE_LINK_URL_ATTRIBUTE_RE = /^(?:href|src|poster|cite|action|formaction|xlink:href)$/i;
const DANGEROUS_LINK_URL_RE = /^\s*(?:javascript|vbscript|data:text\/html)\s*:/i;
