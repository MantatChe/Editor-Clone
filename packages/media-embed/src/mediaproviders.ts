// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import type { AudioEmbedConfig } from './audio/audioembedutils.js';

export interface MediaEmbedProviderDefinition {
	readonly id?: string;
	readonly name: string;
	readonly test?: (url: URL) => boolean;
	readonly getIframeSrc?: (url: URL) => string | null;
	readonly url?: RegExp;
	readonly html?: (match: RegExpMatchArray) => string;
	readonly autoEmbed?: boolean | ((url: URL) => boolean);
}

export interface MediaEmbedResolution {
	readonly url: string;
	readonly provider: string;
	readonly iframeSrc: string;
}

export interface MediaEmbedConfig {
	readonly providers?: readonly MediaEmbedProviderDefinition[];
	readonly extraProviders?: readonly MediaEmbedProviderDefinition[];
	readonly previewInEditing?: boolean;
	/** Applies a restrictive sandbox to provider iframes unless their host is excluded. Defaults to true. */
	readonly sandboxIframes?: boolean;
	/** Exact hosts, URLs, or `*.example.com` patterns that should not receive the sandbox attribute. */
	readonly sandboxIframeExclusions?: readonly string[];
	readonly audio?: AudioEmbedConfig;
}

const EDITOR_MEDIA_RESOLUTION_CACHE = new WeakMap<Editor, Map<string, MediaEmbedResolution>>();

const YOUTUBE_HOSTS = new Set([
	'www.youtube.com',
	'youtube.com',
	'youtu.be',
	'm.youtube.com',
	'www.youtube-nocookie.com',
	'youtube-nocookie.com',
]);
const YOUTUBE_PRIVACY_HOSTS = new Set(['www.youtube-nocookie.com', 'youtube-nocookie.com']);
const APARAT_HOSTS = new Set(['aparat.com', 'www.aparat.com', 'm.aparat.com']);

const GOOGLE_MAPS_HOSTS = new Set([
	'www.google.com',
	'maps.google.com',
	'www.google.co.uk',
	'maps.google.co.uk',
	'www.google.com.au',
	'maps.google.com.au',
	'www.google.ca',
	'maps.google.ca',
	'www.google.de',
	'maps.google.de',
	'www.google.fr',
	'maps.google.fr',
	'www.google.co.jp',
	'maps.google.co.jp',
]);

function isGoogleMapsHost(hostname: string): boolean {
	if (GOOGLE_MAPS_HOSTS.has(hostname)) return true;
	// Allow *.google.com / *.google.<tld> subdomains anchored with a leading dot
	// (rejects lookalikes like evilgoogle.com which only suffix-match).
	return /^maps\.google\.[a-z]{2,3}(\.[a-z]{2,3})?$/.test(hostname);
}

function isGoogleMapsUrl(url: URL): boolean {
	if (isGoogleMapsHost(url.hostname)) {
		return (
			url.pathname.startsWith('/maps') ||
			url.pathname.includes('/maps/') ||
			(url.hostname.startsWith('maps.google.') && url.searchParams.has('cid'))
		);
	}
	if (url.hostname === 'goo.gl') return url.pathname.startsWith('/maps/');
	if (url.hostname === 'maps.app.goo.gl') return url.pathname !== '/';
	return false;
}

export const DEFAULT_MEDIA_EMBED_PROVIDERS: readonly MediaEmbedProviderDefinition[] = [
	{
		id: 'youtube',
		name: 'YouTube',
		test: url => YOUTUBE_HOSTS.has(url.hostname),
		getIframeSrc: url => {
			const id = extractYouTubeId(url);
			if (!id) return null;
			const start = extractYouTubeStart(url);
			const host = YOUTUBE_PRIVACY_HOSTS.has(url.hostname) ? 'www.youtube-nocookie.com' : 'www.youtube.com';
			return `https://${host}/embed/${id}${buildYouTubeEmbedQuery(url, start)}`;
		},
	},
	{
		id: 'vimeo',
		name: 'Vimeo',
		test: url =>
			url.hostname === 'vimeo.com' || url.hostname === 'www.vimeo.com' || url.hostname === 'player.vimeo.com',
		getIframeSrc: url => {
			const id = extractVimeoId(url);
			if (!id) return null;
			const hash = normalizeVimeoPrivateHash(url.searchParams.get('h'));
			return `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ''}`;
		},
	},
	{
		id: 'instagram',
		name: 'Instagram',
		test: url => url.hostname === 'www.instagram.com' || url.hostname === 'instagram.com',
		getIframeSrc: url => {
			const match = url.pathname.match(/\/(?:p|reel|tv)\/([^/]+)/);
			if (!match?.[1]) return null;
			const kind = url.pathname.includes('/reel/') ? 'reel' : 'p';
			return kind === 'reel'
				? `https://www.instagram.com/reel/${match[1]}/embed`
				: `https://www.instagram.com/p/${match[1]}/embed`;
		},
	},
	{
		id: 'twitter',
		name: 'Twitter/X',
		test: url =>
			url.hostname === 'twitter.com' ||
			url.hostname === 'www.twitter.com' ||
			url.hostname === 'x.com' ||
			url.hostname === 'www.x.com',
		getIframeSrc: url => {
			const match = url.pathname.match(/\/status\/(\d+)/);
			return match?.[1] ? `https://platform.twitter.com/embed/Tweet.html?id=${match[1]}` : null;
		},
	},
	{
		id: 'googleMaps',
		name: 'Google Maps',
		test: url => isGoogleMapsUrl(url),
		getIframeSrc: url => {
			// Rewrite embed URLs to the trusted maps.google.com origin rather than
			// returning the raw user href (which could be an attacker-controlled host).
			if (url.pathname.includes('/maps/embed')) {
				return `https://maps.google.com/maps?${url.searchParams.toString()}&output=embed`;
			}
			const atMatch = url.href.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
			if (atMatch) {
				return `https://maps.google.com/maps?q=${atMatch[1]},${atMatch[2]}&output=embed`;
			}
			return `https://maps.google.com/maps?q=${encodeURIComponent(url.href)}&output=embed`;
		},
	},
	{
		id: 'aparat',
		name: 'Aparat',
		test: url => APARAT_HOSTS.has(url.hostname),
		getIframeSrc: url => {
			const id = extractAparatId(url);
			return id ? `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(id)}/vt/frame` : null;
		},
	},
];

export function readMediaEmbedProviders(editor: Editor): MediaEmbedProviderDefinition[] {
	const config = editor.config.get('mediaEmbed') as MediaEmbedConfig | undefined;
	const providers = config?.providers
		? [...config.providers]
		: [...(config?.extraProviders ?? []), ...DEFAULT_MEDIA_EMBED_PROVIDERS];
	return providers
		.map((provider, index) => normalizeMediaEmbedProvider(provider, index))
		.filter((provider): provider is MediaEmbedProviderDefinition => provider !== null);
}

export function shouldPreviewMediaEmbedInEditing(editor: Editor): boolean {
	const config = editor.config.get('mediaEmbed') as MediaEmbedConfig | undefined;
	return config?.previewInEditing ?? true;
}

export function normalizeMediaUrl(raw: string | undefined | null): string | null {
	if (typeof raw !== 'string') return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;
	// Try the input as-is first (covers fully-qualified http(s) URLs).
	const direct = tryHttpUrl(trimmed);
	if (direct) return direct;
	// Common paste case: user omits the scheme (e.g. "youtu.be/abc"). Prepend
	// https:// and retry so the feature does not feel broken for the most common
	// input shape.
	if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
		return tryHttpUrl(`https://${trimmed}`);
	}
	return null;
}

function tryHttpUrl(input: string): string | null {
	try {
		const url = new URL(input);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		return url.href;
	} catch {
		return null;
	}
}

export function resolveMediaEmbed(
	urlString: string,
	providers: readonly MediaEmbedProviderDefinition[],
): MediaEmbedResolution | null {
	const normalized = normalizeMediaUrl(urlString);
	if (!normalized) return null;
	const url = new URL(normalized);
	for (const provider of providers) {
		if (typeof provider.test !== 'function' || typeof provider.getIframeSrc !== 'function') continue;
		if (!provider.test(url)) continue;
		const iframeSrc = provider.getIframeSrc(url);
		if (!iframeSrc || !normalizeMediaUrl(iframeSrc)) continue;
		return { url: normalized, provider: provider.id ?? provider.name, iframeSrc };
	}
	return null;
}

export function resolveMediaEmbedForEditor(editor: Editor, urlString: string): MediaEmbedResolution | null {
	const providers = readMediaEmbedProviders(editor);
	const normalized = normalizeMediaUrl(urlString);
	if (!normalized) return null;
	const key = `${normalized}\n${providers.map(provider => provider.id).join('\n')}`;
	let cache = EDITOR_MEDIA_RESOLUTION_CACHE.get(editor);
	if (!cache) {
		cache = new Map();
		EDITOR_MEDIA_RESOLUTION_CACHE.set(editor, cache);
	}
	const cached = cache.get(key);
	if (cached) return cached;
	const resolution = resolveMediaEmbed(normalized, providers);
	if (resolution) cache.set(key, resolution);
	return resolution;
}

export function resolveAutoMediaEmbedForEditor(editor: Editor, urlString: string): MediaEmbedResolution | null {
	const providers = readMediaEmbedProviders(editor).filter(provider => providerAllowsAutoEmbed(provider, urlString));
	return resolveMediaEmbed(urlString, providers);
}

function providerAllowsAutoEmbed(provider: MediaEmbedProviderDefinition, urlString: string): boolean {
	const autoEmbed = provider.autoEmbed;
	if (autoEmbed === undefined) return true;
	if (typeof autoEmbed === 'boolean') return autoEmbed;
	const normalized = normalizeMediaUrl(urlString);
	if (!normalized) return false;
	return autoEmbed(new URL(normalized));
}

function normalizeMediaEmbedProvider(
	provider: MediaEmbedProviderDefinition,
	index: number,
): MediaEmbedProviderDefinition | null {
	const id = normalizeProviderId(provider.id ?? provider.name, index);
	const name = provider.name || id;
	if (typeof provider.test === 'function' && typeof provider.getIframeSrc === 'function') {
		return { ...provider, id, name };
	}
	if (provider.url instanceof RegExp && typeof provider.html === 'function') {
		return {
			...provider,
			id,
			name,
			test: url => matchLegacyProviderUrl(provider.url!, url) !== null,
			getIframeSrc: url => {
				const match = matchLegacyProviderUrl(provider.url!, url);
				if (!match) return null;
				return extractIframeSrc(provider.html!(match));
			},
		};
	}
	return null;
}

function normalizeProviderId(value: string | undefined, index: number): string {
	const normalized = value?.trim().replace(/\s+/g, '-').toLowerCase();
	return normalized || `custom-${index}`;
}

function matchLegacyProviderUrl(pattern: RegExp, url: URL): RegExpMatchArray | null {
	for (const candidate of legacyProviderUrlCandidates(url)) {
		pattern.lastIndex = 0;
		const match = candidate.match(pattern);
		if (match) return match;
	}
	return null;
}

function legacyProviderUrlCandidates(url: URL): string[] {
	const pathAndQuery = `${url.pathname}${url.search}${url.hash}`;
	return [
		url.href,
		url.href.replace(/^[a-z][a-z0-9+.-]*:\/\//i, ''),
		`${url.hostname}${pathAndQuery}`,
		`${url.host}${pathAndQuery}`,
		pathAndQuery.replace(/^\//, ''),
	];
}

function extractIframeSrc(html: string): string | null {
	const iframeSrc = /<iframe\b[^>]*\bsrc=(["'])(.*?)\1/i.exec(html)?.[2];
	if (iframeSrc) return iframeSrc;
	const direct = normalizeMediaUrl(html);
	return direct;
}

function extractYouTubeId(url: URL): string | null {
	if (url.hostname === 'youtu.be') {
		const id = url.pathname.slice(1).split('/')[0];
		return id || null;
	}
	if (url.pathname.startsWith('/embed/')) {
		const id = url.pathname.slice('/embed/'.length).split('/')[0];
		return id || null;
	}
	const fromQuery = url.searchParams.get('v');
	if (fromQuery) return fromQuery;
	const shortsMatch = url.pathname.match(/^\/shorts\/([^/]+)/);
	return shortsMatch?.[1] ?? null;
}

function extractYouTubeStart(url: URL): number | null {
	const raw = url.searchParams.get('start') ?? url.searchParams.get('time_continue') ?? url.searchParams.get('t');
	if (!raw) return null;
	const seconds = parseYouTubeTimestamp(raw);
	return seconds && seconds > 0 && seconds <= 24 * 60 * 60 ? seconds : null;
}

function buildYouTubeEmbedQuery(url: URL, start: number | null): string {
	const params = new URLSearchParams();
	const rel = normalizeYouTubeRel(url.searchParams.get('rel'));
	const list = normalizeYouTubeList(url.searchParams.get('list'));
	const index = normalizePositiveIntegerParam(url.searchParams.get('index'));
	if (rel !== null) params.set('rel', rel);
	if (list !== null) params.set('list', list);
	if (index !== null) params.set('index', index);
	if (start !== null) params.set('start', String(start));
	const query = params.toString();
	return query ? `?${query}` : '';
}

function normalizeYouTubeRel(value: string | null): string | null {
	if (value === '0' || value === '1') return value;
	return null;
}

function normalizeYouTubeList(value: string | null): string | null {
	if (!value) return null;
	const trimmed = value.trim();
	return /^[A-Za-z0-9_-]{1,128}$/.test(trimmed) ? trimmed : null;
}

function normalizePositiveIntegerParam(value: string | null): string | null {
	if (!value || !/^\d+$/.test(value)) return null;
	const number = Number(value);
	return Number.isSafeInteger(number) && number > 0 ? String(number) : null;
}

function parseYouTubeTimestamp(value: string): number | null {
	const normalized = value.trim().toLowerCase();
	if (/^\d+$/.test(normalized)) return Number(normalized);
	if (/^\d+s$/.test(normalized)) return Number(normalized.slice(0, -1));
	const match = normalized.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
	if (!match) return null;
	const hours = Number(match[1] ?? 0);
	const minutes = Number(match[2] ?? 0);
	const seconds = Number(match[3] ?? 0);
	const total = hours * 3600 + minutes * 60 + seconds;
	return total > 0 ? total : null;
}

function extractVimeoId(url: URL): string | null {
	const pathMatch = url.pathname.match(/\/(?:video\/)?(\d+)/);
	return pathMatch?.[1] ?? null;
}

function normalizeVimeoPrivateHash(value: string | null): string | null {
	if (!value) return null;
	const trimmed = value.trim();
	return /^[A-Za-z0-9_-]{1,128}$/.test(trimmed) ? trimmed : null;
}

function extractAparatId(url: URL): string | null {
	const normalized = url.pathname.replace(/\/+$/, '');
	const direct = normalized.match(/^\/v\/([A-Za-z0-9_-]+)/);
	if (direct?.[1]) return direct[1];
	const embed = normalized.match(/\/video\/video\/embed\/videohash\/([A-Za-z0-9_-]+)/);
	if (embed?.[1]) return embed[1];
	const queryId = url.searchParams.get('v') ?? url.searchParams.get('videohash');
	return queryId && /^[A-Za-z0-9_-]+$/.test(queryId) ? queryId : null;
}
