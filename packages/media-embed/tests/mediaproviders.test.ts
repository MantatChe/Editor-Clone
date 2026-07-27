// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DEFAULT_MEDIA_EMBED_PROVIDERS, normalizeMediaUrl, resolveMediaEmbed } from '../src/mediaproviders.js';

describe('normalizeMediaUrl', () => {
	it('accepts http(s) URLs and rejects invalid input', () => {
		expect(normalizeMediaUrl(' https://youtu.be/abc123 ')).toBe('https://youtu.be/abc123');
		expect(normalizeMediaUrl('ftp://example.com')).toBeNull();
		expect(normalizeMediaUrl('')).toBeNull();
	});

	it('prepends https:// for scheme-less URLs (F-04)', () => {
		expect(normalizeMediaUrl('youtu.be/abc123')).toBe('https://youtu.be/abc123');
		expect(normalizeMediaUrl('www.youtube.com/watch?v=x')).toBe('https://www.youtube.com/watch?v=x');
		// Non-http explicit schemes are still rejected.
		expect(normalizeMediaUrl('ftp://example.com')).toBeNull();
	});
});

describe('resolveMediaEmbed', () => {
	it.each([
		{
			label: 'YouTube watch URL',
			url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
			provider: 'youtube',
			iframeContains: 'youtube.com/embed/dQw4w9WgXcQ',
		},
		{
			label: 'YouTube short link',
			url: 'https://youtu.be/abc123',
			provider: 'youtube',
			iframeContains: 'youtube.com/embed/abc123',
		},
		{
			label: 'row 11644 / reference-editor#12006: YouTube timestamp parameter',
			url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&start=361',
			provider: 'youtube',
			iframeContains: 'youtube.com/embed/dQw4w9WgXcQ?start=361',
		},
		{
			label: 'Vimeo',
			url: 'https://vimeo.com/123456789',
			provider: 'vimeo',
			iframeContains: 'player.vimeo.com/video/123456789',
		},
		{
			label: 'Vimeo private URL with hash',
			url: 'https://vimeo.com/123456789?h=abcDEF123',
			provider: 'vimeo',
			iframeContains: 'player.vimeo.com/video/123456789?h=abcDEF123',
		},
		{
			label: 'Instagram post',
			url: 'https://www.instagram.com/p/ABC123/',
			provider: 'instagram',
			iframeContains: 'instagram.com/p/ABC123/embed',
		},
		{
			label: 'Twitter/X status',
			url: 'https://x.com/user/status/1234567890',
			provider: 'twitter',
			iframeContains: 'platform.twitter.com/embed/Tweet.html?id=1234567890',
		},
		{
			label: 'row 14490 / reference-editor#16435: x.com tweet URL resolves to the Twitter embed provider',
			url: 'https://x.com/reference-editor/status/1781314334376722719',
			provider: 'twitter',
			iframeContains: 'platform.twitter.com/embed/Tweet.html?id=1781314334376722719',
		},
		{
			label: 'Google Maps place link',
			url: 'https://www.google.com/maps/place/Test/@40.7,-74.0,15z',
			provider: 'googleMaps',
			iframeContains: 'maps.google.com/maps?q=',
		},
		{
			label: 'Aparat video',
			url: 'https://www.aparat.com/v/abcDEF12',
			provider: 'aparat',
			iframeContains: 'aparat.com/video/video/embed/videohash/abcDEF12',
		},
	])('$label resolves provider iframe src', ({ url, provider, iframeContains }) => {
		const resolution = resolveMediaEmbed(url, DEFAULT_MEDIA_EMBED_PROVIDERS);
		expect(resolution?.provider).toBe(provider);
		expect(resolution?.iframeSrc).toContain(iframeContains);
	});

	it('row 15803 / reference-editor#18977: preserves Vimeo query parameters in the preview iframe URL', () => {
		const source = 'https://player.vimeo.com/video/932752032?h=cb743661b1';
		const resolution = resolveMediaEmbed(source, DEFAULT_MEDIA_EMBED_PROVIDERS);

		expect(resolution?.iframeSrc).toBe(source);
	});

	it('returns null for unsupported hosts', () => {
		expect(resolveMediaEmbed('https://example.com/video', DEFAULT_MEDIA_EMBED_PROVIDERS)).toBeNull();
	});

	it('rejects lookalike domains that only suffix-match a provider host (F-01)', () => {
		// evilgoogle.com ends with "google.com" but must NOT match the Google Maps
		// provider — that would let an attacker-controlled origin become the iframe src.
		expect(resolveMediaEmbed('https://evilgoogle.com/maps/embed', DEFAULT_MEDIA_EMBED_PROVIDERS)).toBeNull();
		expect(resolveMediaEmbed('https://phishgoogle.com/maps/place/X', DEFAULT_MEDIA_EMBED_PROVIDERS)).toBeNull();
		// A legitimate google.com maps URL still resolves.
		expect(resolveMediaEmbed('https://www.google.com/maps/place/X', DEFAULT_MEDIA_EMBED_PROVIDERS)?.provider).toBe(
			'googleMaps',
		);
	});

	it('rewrites /maps/embed to the trusted maps.google.com origin (F-01)', () => {
		const resolution = resolveMediaEmbed('https://www.google.com/maps/embed?pb=abc', DEFAULT_MEDIA_EMBED_PROVIDERS);
		expect(resolution?.iframeSrc).toContain('maps.google.com/maps');
		expect(resolution?.iframeSrc).not.toContain('evilgoogle.com');
	});
});
