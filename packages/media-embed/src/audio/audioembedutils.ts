// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import {
	AUDIO_ASSET_ID_ATTRIBUTE,
	AUDIO_ASSET_ID_DATA_ATTRIBUTE,
	AUDIO_EMBED_MARKER,
	AUDIO_MIME_TYPE_ATTRIBUTE,
	AUDIO_MIME_TYPE_DATA_ATTRIBUTE,
	AUDIO_SOURCE_ATTRIBUTE,
	AUDIO_SOURCE_DATA_ATTRIBUTE,
	AUDIO_TITLE_ATTRIBUTE,
} from './constants.js';

export type AudioEmbedDataOutputMode = 'semantic' | 'provider';

export type AudioAssetUrlResolver = (assetId: string) => string | null | undefined;

export interface AudioEmbedConfig {
	readonly dataOutput?: AudioEmbedDataOutputMode;
	readonly preload?: string | false | null;
	readonly assetUrlResolver?: AudioAssetUrlResolver | null;
}

export interface AudioEmbedAttributes {
	readonly src: string | null;
	readonly assetId: string | null;
	readonly mimeType: string | null;
	readonly title: string | null;
}

export interface AudioEmbedSnapshot extends AudioEmbedAttributes {
	readonly playableSrc: string | null;
}

const MAX_AUDIO_SOURCE_LENGTH = 4096;
const MAX_AUDIO_ASSET_ID_LENGTH = 256;
const MAX_AUDIO_TITLE_LENGTH = 256;
const DEFAULT_AUDIO_PRELOAD = 'metadata';

export function normalizeAudioSource(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > MAX_AUDIO_SOURCE_LENGTH) return null;
	if (/[\x00-\x1f\x7f\s]/.test(trimmed)) return null;
	if (trimmed.startsWith('/')) {
		if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;
		const path = trimmed.split(/[?#]/, 1)[0] ?? '';
		if (hasAudioPathTraversal(path)) return null;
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

export function normalizeAudioAssetId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > MAX_AUDIO_ASSET_ID_LENGTH) return null;
	if (hasAudioAssetTraversal(trimmed)) return null;
	return /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(trimmed) ? trimmed : null;
}

export function normalizeAudioMimeType(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().toLowerCase();
	if (!trimmed) return null;
	return /^audio\/[a-z0-9][a-z0-9.+-]{0,63}$/.test(trimmed) ? trimmed : null;
}

export function normalizeAudioTitle(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.replace(/[\u0000-\u001f\u007f]+/g, '').trim();
	return trimmed ? trimmed.slice(0, MAX_AUDIO_TITLE_LENGTH) : null;
}

export function normalizeAudioDataOutputMode(value: unknown): AudioEmbedDataOutputMode {
	return value === 'provider' ? 'provider' : 'semantic';
}

export function readAudioEmbedConfig(editor: Editor): AudioEmbedConfig {
	const mediaEmbedConfig = editor.config.get('mediaEmbed') as { audio?: AudioEmbedConfig } | undefined;
	return mediaEmbedConfig?.audio ?? {};
}

export function readAudioDataOutputMode(editor: Editor): AudioEmbedDataOutputMode {
	return normalizeAudioDataOutputMode(readAudioEmbedConfig(editor).dataOutput);
}

export function readAudioPreload(editor: Editor): string | null {
	const raw = readAudioEmbedConfig(editor).preload;
	if (raw === false || raw === null) return null;
	if (raw === undefined) return DEFAULT_AUDIO_PRELOAD;
	const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
	return value === 'none' || value === 'metadata' || value === 'auto' ? value : DEFAULT_AUDIO_PRELOAD;
}

export function resolveAudioAssetUrl(editor: Editor, assetId: string | null): string | null {
	if (!assetId) return null;
	const resolver = readAudioEmbedConfig(editor).assetUrlResolver;
	if (typeof resolver !== 'function') return null;
	try {
		return normalizeAudioSource(resolver(assetId));
	} catch {
		return null;
	}
}

export function normalizeAudioEmbedAttributes(input: {
	readonly src?: unknown;
	readonly assetId?: unknown;
	readonly mimeType?: unknown;
	readonly title?: unknown;
}): AudioEmbedAttributes | null {
	const src = normalizeAudioSource(input.src);
	const assetId = normalizeAudioAssetId(input.assetId);
	if (!src && !assetId) return null;
	return {
		src,
		assetId,
		mimeType: normalizeAudioMimeType(input.mimeType),
		title: normalizeAudioTitle(input.title),
	};
}

export function readAudioEmbedFromModel(editor: Editor, element: model.Element): AudioEmbedSnapshot | null {
	const attrs = normalizeAudioEmbedAttributes({
		src: element.getAttribute(AUDIO_SOURCE_ATTRIBUTE),
		assetId: element.getAttribute(AUDIO_ASSET_ID_ATTRIBUTE),
		mimeType: element.getAttribute(AUDIO_MIME_TYPE_ATTRIBUTE),
		title: element.getAttribute(AUDIO_TITLE_ATTRIBUTE),
	});
	if (!attrs) return null;
	return {
		...attrs,
		playableSrc: attrs.src ?? resolveAudioAssetUrl(editor, attrs.assetId),
	};
}

export function audioModelAttributes(attrs: AudioEmbedAttributes): Record<string, string> {
	return compactAttributes({
		[AUDIO_SOURCE_ATTRIBUTE]: attrs.src,
		[AUDIO_ASSET_ID_ATTRIBUTE]: attrs.assetId,
		[AUDIO_MIME_TYPE_ATTRIBUTE]: attrs.mimeType,
		[AUDIO_TITLE_ATTRIBUTE]: attrs.title,
	});
}

export function writeModelAudioEmbedAttributes(
	writer: model.Writer,
	element: model.Element,
	attrs: AudioEmbedAttributes,
): void {
	writeOptionalModelAttribute(writer, element, AUDIO_SOURCE_ATTRIBUTE, attrs.src);
	writeOptionalModelAttribute(writer, element, AUDIO_ASSET_ID_ATTRIBUTE, attrs.assetId);
	writeOptionalModelAttribute(writer, element, AUDIO_MIME_TYPE_ATTRIBUTE, attrs.mimeType);
	writeOptionalModelAttribute(writer, element, AUDIO_TITLE_ATTRIBUTE, attrs.title);
}

export function audioDataAttributes(snapshot: AudioEmbedSnapshot): Record<string, string> {
	return compactAttributes({
		[AUDIO_EMBED_MARKER]: 'true',
		[AUDIO_SOURCE_DATA_ATTRIBUTE]: snapshot.src,
		[AUDIO_ASSET_ID_DATA_ATTRIBUTE]: snapshot.assetId,
		[AUDIO_MIME_TYPE_DATA_ATTRIBUTE]: snapshot.mimeType,
		title: snapshot.title,
	});
}

export function audioControlAttributes(editor: Editor, snapshot: AudioEmbedSnapshot): Record<string, string> {
	return compactAttributes({
		...audioDataAttributes(snapshot),
		controls: 'controls',
		src: snapshot.playableSrc,
		preload: readAudioPreload(editor),
	});
}

export function readAudioAttributesFromViewElement(element: view.ViewElement): AudioEmbedAttributes | null {
	return normalizeAudioEmbedAttributes({
		src: readViewAudioSource(element),
		assetId: element.getAttribute(AUDIO_ASSET_ID_DATA_ATTRIBUTE),
		mimeType: readViewAudioMimeType(element),
		title: element.getAttribute('title'),
	});
}

export function readViewAudioSource(element: view.ViewElement): string | null {
	const direct =
		element.getAttribute(AUDIO_SOURCE_DATA_ATTRIBUTE) ??
		element.getAttribute('src') ??
		element.getAttribute('data-url');
	const normalizedDirect = normalizeAudioSource(direct);
	if (normalizedDirect) return normalizedDirect;
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement) || child.name !== 'source') continue;
		const fromSource = normalizeAudioSource(child.getAttribute('src'));
		if (fromSource) return fromSource;
	}
	return null;
}

export function readViewAudioMimeType(element: view.ViewElement): string | null {
	const direct = normalizeAudioMimeType(element.getAttribute(AUDIO_MIME_TYPE_DATA_ATTRIBUTE));
	if (direct) return direct;
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement) || child.name !== 'source') continue;
		const fromSource = normalizeAudioMimeType(child.getAttribute('type'));
		if (fromSource) return fromSource;
	}
	return null;
}

export function compactAttributes(values: Record<string, string | null | undefined>): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(values)) {
		if (value == null || value === '') continue;
		out[key] = value;
	}
	return out;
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

function hasAudioPathTraversal(path: string): boolean {
	const decoded = decodeAudioPathToken(path);
	if (decoded === null) return true;
	return [path, decoded].some(candidate => /(?:^|\/)\.\.(?:\/|$)/.test(candidate));
}

function hasAudioAssetTraversal(assetId: string): boolean {
	const decoded = decodeAudioPathToken(assetId);
	if (decoded === null) return true;
	return [assetId, decoded].some(candidate => candidate.split(/[/:]/).some(part => part === '..'));
}

function decodeAudioPathToken(value: string): string | null {
	try {
		return decodeURIComponent(value);
	} catch {
		return null;
	}
}
