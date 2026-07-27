// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { dataprocessor } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { HTML_ATTRIBUTES_ATTRIBUTE, HTML_CONTENT_ATTRIBUTE, HTML_OBJECT_MODEL } from './constants.js';
import { findGhsAllowRule, type GhsConfig } from './ghsconfig.js';
import {
	isExplicitIframeElementAllowed,
	isExplicitFormElementAllowed,
	isExplicitStyleElementAllowed,
	registerGhsKnownElementDirectAttributeSupport,
	registerGhsKnownElementAttributeDowncast,
	registerGhsKnownElementAttributeUpcast,
	readGhsConfig,
	registerGhsDataDowncast,
	registerGhsEditingDowncast,
	registerGhsUpcast,
} from './ghsconversion.js';

/** Registers GHS schema, allow-list upcast, and preserved HTML downcast. */
export default class GeneralHtmlSupportEditing extends Plugin {
	static override readonly pluginName = 'GeneralHtmlSupportEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		const configured = readGhsConfig(editor.config.get('generalHtmlSupport'));
		const config = withProtectedContentRule(withUnsafeEmbedCompatibilityRule(editor, configured));
		const processor = resolveHtmlDataProcessor(editor.data.processor);

		processor?.filterContent(readContentFilterRules(configured, editor.config.get('protect')));
		processor?.protectContent(configured.protect ?? []);
		if (isExplicitStyleElementAllowed(config)) {
			processor?.allowStyleElements(true);
		}
		if (isExplicitIframeElementAllowed(config)) {
			processor?.allowIframeElements(true);
		}
		if (isExplicitFormElementAllowed(config)) {
			processor?.allowFormElements(true);
		}
		processor?.allowAdditionalElementNames(readExplicitAllowedElementNames(config));
		if (allowsDataAttributes(config)) {
			processor?.allowDataAttributes(true);
		}

		editor.model.schema.register(HTML_OBJECT_MODEL, {
			allowIn: ['$root', 'tableCell'],
			allowAttributes: HTML_CONTENT_ATTRIBUTE,
			isObject: true,
			isContent: true,
			isSelectable: true,
		});
		editor.model.schema.extend('$block', { allowAttributes: HTML_ATTRIBUTES_ATTRIBUTE });
		editor.model.schema.setAttributeProperties(HTML_ATTRIBUTES_ATTRIBUTE, { copyOnEnter: false });
		registerGhsKnownElementDirectAttributeSupport(editor, config);

		registerGhsKnownElementAttributeUpcast(editor, config);
		registerGhsUpcast(editor, config);
		registerGhsKnownElementAttributeDowncast(editor.conversion.dataDowncast);
		registerGhsKnownElementAttributeDowncast(editor.conversion.editingDowncast);
		registerGhsDataDowncast(editor.conversion.dataDowncast);
		registerGhsEditingDowncast(editor.conversion.editingDowncast);
	}
}

function withUnsafeEmbedCompatibilityRule(editor: import('@editor-clone/core').Editor, config: GhsConfig): GhsConfig {
	const clipboard = editor.config.get('clipboard') as
		| {
				readonly convertUnsafeEmbeds?: unknown;
				readonly invalidElements?: unknown;
		  }
		| undefined;
	const enabled = (clipboard?.convertUnsafeEmbeds ?? editor.config.get('convert_unsafe_embeds')) === true;
	if (!enabled) return config;

	const invalid = normalizeInvalidElementNames(clipboard?.invalidElements ?? editor.config.get('invalid_elements'));
	if (invalid.has('iframe') || invalid.has('object') || findGhsAllowRule('iframe', config)) return config;

	return {
		...config,
		allow: [
			...(config.allow ?? []),
			{
				name: 'iframe',
				attributes: ['src', 'title', 'width', 'height', 'sandbox', 'loading', 'referrerpolicy'],
			},
		],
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

const PROTECTED_CONTENT_TAG = 'editor-protected';
const PROTECTED_CONTENT_ATTR = 'data-editor-clone-protected';

function withProtectedContentRule(config: ReturnType<typeof readGhsConfig>): ReturnType<typeof readGhsConfig> {
	if (!config.protect?.length) return config;
	return {
		...config,
		allow: [...(config.allow ?? []), { name: PROTECTED_CONTENT_TAG, attributes: [PROTECTED_CONTENT_ATTR] }],
	};
}

function readContentFilterRules(
	config: ReturnType<typeof readGhsConfig>,
	compatibilityProtect: unknown,
): dataprocessor.HtmlContentFilterRule[] {
	const compatibilityRules = Array.isArray(compatibilityProtect)
		? compatibilityProtect
				.filter((pattern): pattern is RegExp => pattern instanceof RegExp)
				.map(pattern => ({ pattern, replacement: '' }))
		: [];
	const removeRules = (config.contentFilter?.remove ?? []).map(pattern => ({ pattern, replacement: '' }));
	const replaceRules = (config.contentFilter?.replace ?? []).map(rule => ({
		pattern: rule.pattern,
		replacement: rule.replacement ?? '',
	}));
	return [...compatibilityRules, ...removeRules, ...replaceRules];
}

function readExplicitAllowedElementNames(config: ReturnType<typeof readGhsConfig>): string[] {
	return (config.allow ?? []).flatMap(rule => (typeof rule.name === 'string' ? [rule.name] : []));
}

function allowsDataAttributes(config: ReturnType<typeof readGhsConfig>): boolean {
	return (config.allow ?? []).some(rule => {
		if (rule.attributes === true) return true;
		if (Array.isArray(rule.attributes)) {
			return rule.attributes.some(name => name.toLowerCase().startsWith('data-'));
		}
		if (rule.attributes && typeof rule.attributes === 'object') {
			return Object.keys(rule.attributes).some(name => name.toLowerCase().startsWith('data-'));
		}
		return false;
	});
}

function resolveHtmlDataProcessor(
	processor: dataprocessor.DataProcessor,
	seen: WeakSet<object> = new WeakSet(),
): dataprocessor.HtmlDataProcessor | null {
	if (processor instanceof dataprocessor.HtmlDataProcessor) return processor;
	if (!processor || typeof processor !== 'object' || seen.has(processor)) return null;
	seen.add(processor);

	const wrapped = processor as { readonly htmlProcessor?: unknown; readonly innerProcessor?: unknown };
	for (const candidate of [wrapped.htmlProcessor, wrapped.innerProcessor]) {
		if (isDataProcessor(candidate)) {
			const resolved = resolveHtmlDataProcessor(candidate, seen);
			if (resolved) return resolved;
		}
	}
	return null;
}

function isDataProcessor(value: unknown): value is dataprocessor.DataProcessor {
	return (
		!!value &&
		typeof value === 'object' &&
		typeof (value as { toView?: unknown }).toView === 'function' &&
		typeof (value as { toData?: unknown }).toData === 'function'
	);
}
