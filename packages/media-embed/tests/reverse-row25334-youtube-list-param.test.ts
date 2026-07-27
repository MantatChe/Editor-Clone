// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DEFAULT_MEDIA_EMBED_PROVIDERS, resolveMediaEmbed } from '../src/index.js';

describe('reverse row 25334 / tinymce#2547 YouTube playlist embed URL', () => {
	it('preserves a safe YouTube list parameter when normalizing an embed URL', () => {
		const resolved = resolveMediaEmbed(
			'https://www.youtube.com/embed/K0n7I_HnV18?list=PLxmGWMXKfr9pdfc-Vxi81hZpNJyHJy8YA',
			DEFAULT_MEDIA_EMBED_PROVIDERS,
		);

		expect(resolved?.iframeSrc).toBe(
			'https://www.youtube.com/embed/K0n7I_HnV18?list=PLxmGWMXKfr9pdfc-Vxi81hZpNJyHJy8YA',
		);
	});
});
