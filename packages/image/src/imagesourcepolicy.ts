// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

export type ImageSourceMatcher = string | RegExp | ((src: string, url: URL | null) => boolean);

export interface ImageSourcePolicy {
	readonly allow?: readonly ImageSourceMatcher[] | null;
	readonly disallow?: readonly ImageSourceMatcher[] | null;
}

export function readImageSourcePolicy(editor: Editor): ImageSourcePolicy | null {
	const raw = editor.config.get('image.sourcePolicy');
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as { readonly allow?: unknown; readonly disallow?: unknown };
	const allow = Array.isArray(record.allow) ? record.allow.filter(isSourceMatcher) : null;
	const disallow = Array.isArray(record.disallow) ? record.disallow.filter(isSourceMatcher) : null;
	if (!allow?.length && !disallow?.length) return null;
	return { allow, disallow };
}

export function isImageSourceAllowedByPolicy(src: string, policy: ImageSourcePolicy | null | undefined): boolean {
	if (!policy) return true;
	const url = parseUrl(src);
	const disallow = policy.disallow ?? [];
	if (disallow.some(matcher => matcherMatchesSource(matcher, src, url))) return false;
	const allow = policy.allow ?? [];
	if (allow.length === 0) return true;
	return allow.some(matcher => matcherMatchesSource(matcher, src, url));
}

function isSourceMatcher(value: unknown): value is ImageSourceMatcher {
	return typeof value === 'string' || value instanceof RegExp || typeof value === 'function';
}

function matcherMatchesSource(matcher: ImageSourceMatcher, src: string, url: URL | null): boolean {
	if (typeof matcher === 'function') return matcher(src, url) === true;
	if (matcher instanceof RegExp) {
		matcher.lastIndex = 0;
		return matcher.test(src);
	}
	const pattern = matcher.trim();
	if (!pattern) return false;
	if (pattern.endsWith('*')) return src.startsWith(pattern.slice(0, -1));
	if (src === pattern || src.startsWith(pattern)) return true;
	if (!url) return false;
	return url.origin === pattern || url.hostname === pattern;
}

function parseUrl(src: string): URL | null {
	try {
		return new URL(src);
	} catch {
		return null;
	}
}
