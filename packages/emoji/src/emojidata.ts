// SPDX-License-Identifier: MIT

import type { EmojiMartData } from '@emoji-mart/data';
import emojiRegex from 'emoji-regex';
import { DEFAULT_EMOJI_RESULT_LIMIT } from './constants.js';

export interface EmojiEntry {
	readonly id: string;
	readonly name: string;
	readonly native?: string;
	readonly keywords: readonly string[];
	/** Safe URL for a custom image emoticon. Animated GIF, APNG, and WebP assets remain animated. */
	readonly imageUrl?: string;
	readonly alt?: string;
	readonly width?: number;
	readonly height?: number;
}

const EMOJI_MATCH = emojiRegex();
const BOOTSTRAP_CATALOG: readonly EmojiEntry[] = Object.freeze([
	{ id: 'grinning', name: 'Grinning Face', native: '😀', keywords: ['grinning', 'smile', 'happy'] },
	{ id: 'smile', name: 'Smiling Face', native: '😄', keywords: ['smile', 'happy', 'joy'] },
	{ id: 'thumbsup', name: 'Thumbs Up', native: '👍', keywords: ['thumbs', 'up', 'like', '+1'] },
	{ id: 'heart', name: 'Red Heart', native: '❤️', keywords: ['heart', 'love'] },
	{ id: 'tada', name: 'Party Popper', native: '🎉', keywords: ['party', 'tada', 'celebration'] },
	{ id: 'rocket', name: 'Rocket', native: '🚀', keywords: ['rocket', 'launch', 'ship'] },
	{ id: 'check_mark', name: 'Check Mark', native: '✅', keywords: ['check', 'done', 'complete'] },
	{ id: 'warning', name: 'Warning', native: '⚠️', keywords: ['warning', 'alert'] },
]);

let catalog: readonly EmojiEntry[] = BOOTSTRAP_CATALOG;
let catalogLoadPromise: Promise<readonly EmojiEntry[]> | null = null;

export interface EmojiCatalogConfig {
	readonly definitions?: unknown;
	readonly definitionsUrl?: string;
	readonly definitionsUrlBase?: string;
}

export function getEmojiCatalog(): readonly EmojiEntry[] {
	return catalog;
}

export function loadEmojiCatalog(): Promise<readonly EmojiEntry[]> {
	if (catalog !== BOOTSTRAP_CATALOG) return Promise.resolve(catalog);
	if (catalogLoadPromise) return catalogLoadPromise;

	catalogLoadPromise = import('@emoji-mart/data/sets/15/native.json')
		.then(module => {
			catalog = Object.freeze(createEntriesFromEmojiMartData(module.default as EmojiMartData));
			return catalog;
		})
		.catch(() => catalog);

	return catalogLoadPromise;
}

export function configureEmojiCatalog(config: EmojiCatalogConfig | undefined): void {
	const entries = createEntriesFromUnknownDefinitions(config?.definitions);
	if (entries) {
		catalog = Object.freeze(entries);
		catalogLoadPromise = Promise.resolve(catalog);
		return;
	}

	if (config?.definitionsUrl) {
		catalog = BOOTSTRAP_CATALOG;
		catalogLoadPromise = fetchEmojiDefinitions(config.definitionsUrl, config.definitionsUrlBase);
		return;
	}

	catalog = BOOTSTRAP_CATALOG;
	catalogLoadPromise = null;
}

export function resolveEmojiDefinitionsUrl(definitionsUrl: string, definitionsUrlBase?: string): URL {
	if (definitionsUrlBase) return new URL(definitionsUrl, definitionsUrlBase);
	try {
		return new URL(definitionsUrl);
	} catch {
		const base =
			typeof document !== 'undefined'
				? document.baseURI
				: typeof location !== 'undefined'
					? location.href
					: 'http://localhost/';
		return new URL(definitionsUrl, base);
	}
}

function fetchEmojiDefinitions(definitionsUrl: string, definitionsUrlBase?: string): Promise<readonly EmojiEntry[]> {
	if (typeof fetch !== 'function') return Promise.resolve(catalog);
	const url = resolveEmojiDefinitionsUrl(definitionsUrl, definitionsUrlBase).toString();
	return fetch(url)
		.then(response => {
			if (!response.ok) throw new Error(`Emoji definitions request failed: ${response.status}`);
			return response.json();
		})
		.then(data => {
			const entries = createEntriesFromUnknownDefinitions(data);
			if (entries) catalog = Object.freeze(entries);
			return catalog;
		})
		.catch(() => catalog);
}

function createEntriesFromEmojiMartData(data: EmojiMartData): EmojiEntry[] {
	const entries: EmojiEntry[] = [];
	for (const emoji of Object.values(data.emojis)) {
		const native = emoji.skins[0]?.native;
		if (!native) continue;
		entries.push({
			id: emoji.id,
			name: emoji.name,
			native,
			keywords: emoji.keywords,
		});
	}
	return entries;
}

function createEntriesFromUnknownDefinitions(definitions: unknown): EmojiEntry[] | null {
	if (definitions === undefined || definitions === null) return null;
	if (typeof definitions === 'string') {
		try {
			return createEntriesFromUnknownDefinitions(JSON.parse(definitions));
		} catch {
			return null;
		}
	}
	if (Array.isArray(definitions)) {
		const entries = definitions.map(readEmojiEntry).filter((entry): entry is EmojiEntry => entry !== null);
		return entries.length > 0 ? entries : null;
	}
	if (isEmojiMartDataLike(definitions)) {
		return createEntriesFromEmojiMartData(definitions as EmojiMartData);
	}
	if (isPlainRecord(definitions)) {
		const entries = Object.entries(definitions)
			.map(([id, definition]) =>
				isPlainRecord(definition)
					? readEmojiEntry({
							id,
							name: typeof definition.name === 'string' ? definition.name : id.replaceAll(/[_-]+/g, ' '),
							...definition,
						})
					: null,
			)
			.filter((entry): entry is EmojiEntry => entry !== null);
		return entries.length > 0 ? entries : null;
	}
	return null;
}

function readEmojiEntry(value: unknown): EmojiEntry | null {
	if (!value || typeof value !== 'object') return null;
	const object = value as Partial<EmojiEntry> & {
		readonly char?: unknown;
		readonly src?: unknown;
		readonly url?: unknown;
	};
	if (typeof object.id !== 'string' || typeof object.name !== 'string') return null;
	const id = normalizeEmojiId(object.id);
	const name = normalizeEmojiLabel(object.name);
	if (!id || !name) return null;
	const nativeCandidate = typeof object.native === 'string' ? object.native : object.char;
	const native =
		typeof nativeCandidate === 'string' && isEmojiCharacter(nativeCandidate) ? nativeCandidate : undefined;
	const imageUrl = normalizeEmojiImageUrl(object.imageUrl ?? object.src ?? object.url);
	if (!native && !imageUrl) return null;
	const alt = imageUrl ? (normalizeEmojiLabel(object.alt) ?? name) : undefined;
	const width = imageUrl ? normalizeEmojiImageDimension(object.width) : undefined;
	const height = imageUrl ? normalizeEmojiImageDimension(object.height) : undefined;
	return {
		id,
		name,
		...(native ? { native } : {}),
		keywords: Array.isArray(object.keywords) ? object.keywords.map(String) : [],
		...(imageUrl ? { imageUrl, alt, width, height } : {}),
	};
}

function isEmojiMartDataLike(value: unknown): boolean {
	return Boolean(value && typeof value === 'object' && !Array.isArray(value) && 'emojis' in value);
}

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function isEmojiCharacter(value: string): boolean {
	if (!value) return false;
	// emoji-regex returns a global RegExp; reuse breaks consecutive `.test()` calls.
	return value.match(EMOJI_MATCH)?.[0] === value;
}

/** Normalizes an arbitrary catalog/command value and rejects active-content image sources. */
export function normalizeEmojiEntry(value: unknown): EmojiEntry | null {
	return readEmojiEntry(value);
}

/** Accepts same-origin relative URLs, HTTP(S), and raster image data URLs; active-content schemes are rejected. */
export function normalizeEmojiImageUrl(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const raw = value.trim();
	if (!raw || /[\u0000-\u001f\u007f]/u.test(raw)) return null;
	if (/^data:/i.test(raw)) {
		return /^data:image\/(?:apng|gif|png|webp);base64,[a-z0-9+/=\s]+$/i.test(raw) ? raw : null;
	}
	if (/^(?:https?):\/\/[^\s]+$/i.test(raw)) return raw;
	if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) return null;
	if (raw.startsWith('#') || raw.includes('\\')) return null;
	return raw;
}

function normalizeEmojiId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim();
	if (!normalized || normalized.length > 100 || /[\u0000-\u001f\u007f]/u.test(normalized)) return null;
	return normalized;
}

function normalizeEmojiLabel(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.replace(/[\u0000-\u001f\u007f]/gu, '').trim();
	return normalized ? normalized.slice(0, 200) : null;
}

function normalizeEmojiImageDimension(value: unknown): number {
	const numeric = typeof value === 'number' ? value : Number(value);
	if (!Number.isFinite(numeric)) return 24;
	return Math.min(1024, Math.max(1, Math.round(numeric)));
}

export function searchEmojis(query: string, limit = DEFAULT_EMOJI_RESULT_LIMIT): readonly EmojiEntry[] {
	const normalized = query.trim().toLowerCase();
	const source = getEmojiCatalog();
	if (!normalized) return source.slice(0, limit);

	const tokens = normalized.split(/\s+/).filter(Boolean);
	const results: Array<{ entry: EmojiEntry; score: number; index: number }> = [];
	for (const entry of source) {
		const score = scoreEmojiMatch(entry, normalized, tokens);
		if (score === null) continue;
		results.push({ entry, score, index: results.length });
	}
	return results
		.sort((a, b) => b.score - a.score || a.index - b.index)
		.slice(0, limit)
		.map(result => result.entry);
}

function scoreEmojiMatch(entry: EmojiEntry, normalizedQuery: string, tokens: readonly string[]): number | null {
	const id = entry.id.toLowerCase();
	const name = entry.name.toLowerCase();
	const keywords = entry.keywords.map(keyword => keyword.toLowerCase());
	const searchable = [id, name, ...keywords];
	if (id === normalizedQuery) return 1000;
	if (name === normalizedQuery) return 950;
	if (name.includes(normalizedQuery)) return 900 - name.indexOf(normalizedQuery);
	if (id.includes(normalizedQuery)) return 820 - id.indexOf(normalizedQuery);
	if (keywords.some(keyword => keyword.includes(normalizedQuery))) return 760;
	if (tokens.length > 1 && tokens.every(token => searchable.some(value => value.includes(token)))) {
		const nameTokenHits = tokens.filter(token => name.includes(token)).length;
		return 500 + nameTokenHits * 20;
	}
	return null;
}

export interface ColonEmojiQueryMatch {
	readonly query: string;
	readonly markerStart: number;
}

const COLON_QUERY = /:([a-z0-9_+-]*)$/i;

/** Returns the `:query` fragment ending at the caret when present. */
export function matchColonEmojiQuery(textBefore: string): ColonEmojiQueryMatch | null {
	const match = textBefore.match(COLON_QUERY);
	if (!match) return null;
	const marker = match[0] ?? '';
	const markerStart = textBefore.length - marker.length;
	if (markerStart > 0 && textBefore[markerStart - 1] === ':') return null;
	return {
		query: match[1] ?? '',
		markerStart,
	};
}
