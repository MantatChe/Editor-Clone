// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { MEDIA_EMBED_CLASS, MEDIA_EMBED_MARKER, MEDIA_PROVIDER_ATTRIBUTE, MEDIA_URL_ATTRIBUTE } from './constants.js';
import { resolveMediaEmbedForEditor, type MediaEmbedConfig, type MediaEmbedResolution } from './mediaproviders.js';

export const DEFAULT_MEDIA_EMBED_SANDBOX_EXCLUSIONS = ['youtube-nocookie.com', 'www.youtube-nocookie.com'] as const;

export function readMediaEmbedFromModel(editor: Editor, element: model.Element): MediaEmbedResolution | null {
	const url = element.getAttribute(MEDIA_URL_ATTRIBUTE);
	if (typeof url !== 'string' || !url) return null;
	return resolveMediaEmbedForEditor(editor, url);
}

export function isMediaEmbedViewElement(element: { getAttribute(name: string): string | undefined }): boolean {
	if (element.getAttribute(MEDIA_EMBED_MARKER) === 'true') return true;
	return (element.getAttribute('class') ?? '').split(/\s+/).includes(MEDIA_EMBED_CLASS);
}

export function readUrlFromViewElement(element: {
	getAttribute(name: string): string | undefined;
	getChildren?: () => Iterable<unknown>;
}): string | null {
	const fromData = element.getAttribute('data-url');
	if (typeof fromData === 'string' && fromData.length > 0) return fromData;
	const fromOembed = element.getAttribute('data-oembed-url');
	if (typeof fromOembed === 'string' && fromOembed.length > 0) return fromOembed;
	for (const child of element.getChildren?.() ?? []) {
		if (!child || typeof child !== 'object') continue;
		const candidate = child as { readonly name?: unknown; getAttribute?: (name: string) => string | undefined };
		if (candidate.name !== 'oembed' || typeof candidate.getAttribute !== 'function') continue;
		const url = candidate.getAttribute('url');
		if (typeof url === 'string' && url.length > 0) return url;
	}
	return null;
}

export function mediaEmbedIframeAttributes(editor: Editor, resolution: MediaEmbedResolution): Record<string, string> {
	const attributes: Record<string, string> = {
		src: resolution.iframeSrc,
		frameborder: '0',
		allowfullscreen: 'true',
		loading: 'lazy',
		title: `${resolution.provider} embed`,
	};
	if (shouldSandboxMediaEmbed(editor, resolution.iframeSrc)) {
		attributes.sandbox = mediaEmbedSandboxAttribute();
	}
	return attributes;
}

export function mediaEmbedSandboxAttribute(): string {
	return 'allow-scripts allow-popups allow-presentation';
}

export function shouldSandboxMediaEmbed(editor: Editor, iframeSrc: string): boolean {
	const config = editor.config.get('mediaEmbed') as MediaEmbedConfig | undefined;
	if (config?.sandboxIframes === false) return false;
	const hostname = normalizedHostname(iframeSrc);
	if (!hostname) return true;
	const exclusions = config?.sandboxIframeExclusions ?? DEFAULT_MEDIA_EMBED_SANDBOX_EXCLUSIONS;
	return !exclusions.some(exclusion => hostnameMatchesSandboxExclusion(hostname, exclusion));
}

function hostnameMatchesSandboxExclusion(hostname: string, rawExclusion: string): boolean {
	const normalized = normalizeSandboxExclusion(rawExclusion);
	if (!normalized) return false;
	if (!normalized.wildcard) return hostname === normalized.hostname;
	return hostname === normalized.hostname || hostname.endsWith(`.${normalized.hostname}`);
}

function normalizeSandboxExclusion(raw: string): { readonly hostname: string; readonly wildcard: boolean } | null {
	if (typeof raw !== 'string') return null;
	let value = raw.trim().toLowerCase();
	if (!value) return null;
	const wildcard = value.startsWith('*.');
	if (wildcard) value = value.slice(2);
	const fromUrl = normalizedHostname(value);
	const hostname = fromUrl ?? normalizeHostnameLiteral(value);
	return hostname ? { hostname, wildcard } : null;
}

function normalizedHostname(value: string): string | null {
	try {
		return normalizeHostnameLiteral(new URL(value).hostname);
	} catch {
		return null;
	}
}

function normalizeHostnameLiteral(value: string): string | null {
	const hostname = value.replace(/\.$/u, '').toLowerCase();
	if (!hostname || hostname.includes('/') || hostname.includes(':') || /\s/u.test(hostname)) return null;
	if (!/^[a-z0-9.-]+$/u.test(hostname) || hostname.startsWith('.') || hostname.endsWith('.')) return null;
	return hostname;
}

export function mediaEmbedDataAttributes(resolution: MediaEmbedResolution): Record<string, string> {
	return {
		class: MEDIA_EMBED_CLASS,
		[MEDIA_EMBED_MARKER]: 'true',
		'data-url': resolution.url,
		'data-provider': resolution.provider,
	};
}

export function writeModelMediaEmbedAttributes(
	writer: model.Writer,
	element: model.Element,
	resolution: MediaEmbedResolution,
): void {
	writer.setAttribute(MEDIA_URL_ATTRIBUTE, resolution.url, element);
	writer.setAttribute(MEDIA_PROVIDER_ATTRIBUTE, resolution.provider, element);
}

export function modelAttributesFromResolution(resolution: MediaEmbedResolution): Record<string, string> {
	return {
		[MEDIA_URL_ATTRIBUTE]: resolution.url,
		[MEDIA_PROVIDER_ATTRIBUTE]: resolution.provider,
	};
}
