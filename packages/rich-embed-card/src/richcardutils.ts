// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import {
	RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE,
	RICH_EMBED_CARD_DESCRIPTION_DATA_ATTRIBUTE,
	RICH_EMBED_CARD_IMAGE_ATTRIBUTE,
	RICH_EMBED_CARD_IMAGE_DATA_ATTRIBUTE,
	RICH_EMBED_CARD_MARKER,
	RICH_EMBED_CARD_PROVIDER_ATTRIBUTE,
	RICH_EMBED_CARD_PROVIDER_DATA_ATTRIBUTE,
	RICH_EMBED_CARD_TITLE_ATTRIBUTE,
	RICH_EMBED_CARD_TITLE_DATA_ATTRIBUTE,
	RICH_EMBED_CARD_URL_ATTRIBUTE,
	RICH_EMBED_CARD_URL_DATA_ATTRIBUTE,
} from './constants.js';

export interface RichEmbedCardMetadata {
	readonly title?: string | null;
	readonly description?: string | null;
	readonly image?: string | null;
	readonly provider?: string | null;
}

export interface RichEmbedCardAttributes extends RichEmbedCardMetadata {
	readonly url: string;
	readonly title: string | null;
	readonly description: string | null;
	readonly image: string | null;
	readonly provider: string | null;
}

export interface RichEmbedCardResolverInput {
	readonly url: string;
}

export type RichEmbedCardMetadataResolver = (
	input: RichEmbedCardResolverInput,
) => RichEmbedCardMetadata | null | undefined | Promise<RichEmbedCardMetadata | null | undefined>;

export interface RichEmbedCardConfig {
	readonly metadataResolver?: RichEmbedCardMetadataResolver | null;
	readonly convertPastedUrls?: boolean;
}

const MAX_RICH_CARD_URL_LENGTH = 4096;
const MAX_RICH_CARD_TITLE_LENGTH = 256;
const MAX_RICH_CARD_DESCRIPTION_LENGTH = 512;
const MAX_RICH_CARD_PROVIDER_LENGTH = 96;

export function normalizeRichCardUrl(value: unknown): string | null {
	return normalizeSafeCardUrl(value, { allowRootRelative: true });
}

export function normalizePastedRichCardUrl(value: unknown): string | null {
	return normalizeSafeCardUrl(value, { allowRootRelative: false });
}

export function normalizeRichCardImage(value: unknown): string | null {
	return normalizeSafeCardUrl(value, { allowRootRelative: true });
}

export function normalizeRichCardTitle(value: unknown): string | null {
	return normalizeCardText(value, MAX_RICH_CARD_TITLE_LENGTH);
}

export function normalizeRichCardDescription(value: unknown): string | null {
	return normalizeCardText(value, MAX_RICH_CARD_DESCRIPTION_LENGTH);
}

export function normalizeRichCardProvider(value: unknown): string | null {
	return normalizeCardText(value, MAX_RICH_CARD_PROVIDER_LENGTH);
}

export function normalizeRichEmbedCardAttributes(input: {
	readonly url?: unknown;
	readonly title?: unknown;
	readonly description?: unknown;
	readonly image?: unknown;
	readonly provider?: unknown;
}): RichEmbedCardAttributes | null {
	const url = normalizeRichCardUrl(input.url);
	if (!url) return null;
	return {
		url,
		title: normalizeRichCardTitle(input.title),
		description: normalizeRichCardDescription(input.description),
		image: normalizeRichCardImage(input.image),
		provider: normalizeRichCardProvider(input.provider),
	};
}

export function hasRichEmbedCardMetadata(attrs: RichEmbedCardAttributes): boolean {
	return !!(attrs.title || attrs.description || attrs.image || attrs.provider);
}

export function richCardModelAttributes(attrs: RichEmbedCardAttributes): Record<string, string> {
	return compactAttributes({
		[RICH_EMBED_CARD_URL_ATTRIBUTE]: attrs.url,
		[RICH_EMBED_CARD_TITLE_ATTRIBUTE]: attrs.title,
		[RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE]: attrs.description,
		[RICH_EMBED_CARD_IMAGE_ATTRIBUTE]: attrs.image,
		[RICH_EMBED_CARD_PROVIDER_ATTRIBUTE]: attrs.provider,
	});
}

export function richCardDataAttributes(attrs: RichEmbedCardAttributes): Record<string, string> {
	return compactAttributes({
		[RICH_EMBED_CARD_MARKER]: 'true',
		[RICH_EMBED_CARD_URL_DATA_ATTRIBUTE]: attrs.url,
		[RICH_EMBED_CARD_TITLE_DATA_ATTRIBUTE]: attrs.title,
		[RICH_EMBED_CARD_DESCRIPTION_DATA_ATTRIBUTE]: attrs.description,
		[RICH_EMBED_CARD_IMAGE_DATA_ATTRIBUTE]: attrs.image,
		[RICH_EMBED_CARD_PROVIDER_DATA_ATTRIBUTE]: attrs.provider,
	});
}

export function readRichCardFromModel(element: model.Element): RichEmbedCardAttributes | null {
	return normalizeRichEmbedCardAttributes({
		url: element.getAttribute(RICH_EMBED_CARD_URL_ATTRIBUTE),
		title: element.getAttribute(RICH_EMBED_CARD_TITLE_ATTRIBUTE),
		description: element.getAttribute(RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE),
		image: element.getAttribute(RICH_EMBED_CARD_IMAGE_ATTRIBUTE),
		provider: element.getAttribute(RICH_EMBED_CARD_PROVIDER_ATTRIBUTE),
	});
}

export function writeRichCardModelAttributes(
	writer: model.Writer,
	element: model.Element,
	attrs: RichEmbedCardAttributes,
): void {
	writeOptionalModelAttribute(writer, element, RICH_EMBED_CARD_URL_ATTRIBUTE, attrs.url);
	writeOptionalModelAttribute(writer, element, RICH_EMBED_CARD_TITLE_ATTRIBUTE, attrs.title);
	writeOptionalModelAttribute(writer, element, RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE, attrs.description);
	writeOptionalModelAttribute(writer, element, RICH_EMBED_CARD_IMAGE_ATTRIBUTE, attrs.image);
	writeOptionalModelAttribute(writer, element, RICH_EMBED_CARD_PROVIDER_ATTRIBUTE, attrs.provider);
}

export function readRichCardFromViewElement(element: view.ViewElement): RichEmbedCardAttributes | null {
	return normalizeRichEmbedCardAttributes({
		url: readCardUrlFromView(element),
		title:
			element.getAttribute(RICH_EMBED_CARD_TITLE_DATA_ATTRIBUTE) ??
			readTextFromFirstClass(element, 'rich-embed-card__title'),
		description:
			element.getAttribute(RICH_EMBED_CARD_DESCRIPTION_DATA_ATTRIBUTE) ??
			readTextFromFirstClass(element, 'rich-embed-card__description'),
		image: element.getAttribute(RICH_EMBED_CARD_IMAGE_DATA_ATTRIBUTE) ?? readImageFromView(element),
		provider:
			element.getAttribute(RICH_EMBED_CARD_PROVIDER_DATA_ATTRIBUTE) ??
			readTextFromFirstClass(element, 'rich-embed-card__provider'),
	});
}

export function readRichEmbedCardConfig(editor: Editor): RichEmbedCardConfig {
	return (editor.config.get('richEmbedCard') as RichEmbedCardConfig | undefined) ?? {};
}

export function readRichCardMetadataResolver(editor: Editor): RichEmbedCardMetadataResolver | null {
	const resolver = readRichEmbedCardConfig(editor).metadataResolver;
	return typeof resolver === 'function' ? resolver : null;
}

export function shouldConvertPastedUrls(editor: Editor): boolean {
	return readRichEmbedCardConfig(editor).convertPastedUrls !== false;
}

export function compactAttributes(values: Record<string, string | null | undefined>): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(values)) {
		if (value == null || value === '') continue;
		out[key] = value;
	}
	return out;
}

function normalizeSafeCardUrl(value: unknown, options: { allowRootRelative: boolean }): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > MAX_RICH_CARD_URL_LENGTH) return null;
	if (/[\x00-\x1f\x7f\s]/.test(trimmed)) return null;
	if (trimmed.startsWith('/')) {
		if (!options.allowRootRelative || trimmed.startsWith('//') || trimmed.includes('\\')) return null;
		const path = trimmed.split(/[?#]/, 1)[0] ?? '';
		if (hasCardPathTraversal(path)) return null;
		return trimmed;
	}
	try {
		const url = new URL(trimmed);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		return url.href;
	} catch {
		return null;
	}
}

function normalizeCardText(value: unknown, maxLength: number): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return normalized ? normalized.slice(0, maxLength) : null;
}

function writeOptionalModelAttribute(
	writer: model.Writer,
	element: model.Element,
	key: string,
	value: string | null,
): void {
	if (value) writer.setAttribute(key, value, element);
	else writer.removeAttribute(key, element);
}

function readCardUrlFromView(element: view.ViewElement): string | null {
	const direct = element.getAttribute(RICH_EMBED_CARD_URL_DATA_ATTRIBUTE) ?? element.getAttribute('data-url');
	const normalizedDirect = normalizeRichCardUrl(direct);
	if (normalizedDirect) return normalizedDirect;
	const link = findFirstElement(element, child => child.name === 'a');
	return normalizeRichCardUrl(link?.getAttribute('href'));
}

function readImageFromView(element: view.ViewElement): string | null {
	const image = findFirstElement(element, child => child.name === 'img');
	return normalizeRichCardImage(image?.getAttribute('src'));
}

function readTextFromFirstClass(element: view.ViewElement, className: string): string | null {
	const found = findFirstElement(element, child => hasClass(child, className));
	return found ? collectViewText(found) : null;
}

function findFirstElement(
	element: view.ViewElement,
	predicate: (candidate: view.ViewElement) => boolean,
): view.ViewElement | null {
	if (predicate(element)) return element;
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		const found = findFirstElement(child, predicate);
		if (found) return found;
	}
	return null;
}

function hasClass(element: view.ViewElement, className: string): boolean {
	return (element.getAttribute('class') ?? '').split(/\s+/).includes(className);
}

function collectViewText(element: view.ViewElement): string {
	let out = '';
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewText) out += child.data;
		else if (child instanceof view.ViewElement) out += collectViewText(child);
	}
	return out;
}

function hasCardPathTraversal(path: string): boolean {
	const decoded = decodeCardPathToken(path);
	if (decoded === null) return true;
	return [path, decoded].some(candidate => /(?:^|\/)\.\.(?:\/|$)/.test(candidate));
}

function decodeCardPathToken(value: string): string | null {
	try {
		return decodeURIComponent(value);
	} catch {
		return null;
	}
}
