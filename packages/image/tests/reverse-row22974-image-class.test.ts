// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Image } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 22974 / slab/quill#4212 image class attributes', () => {
	it('preserves safe class attributes on block and inline images by default', async () => {
		const editor = await TestEditor.create({}, [Image]);
		const src = 'data:image/png;base64,AAAA';

		editor.setData(
			`<figure class="image"><img src="${src}" alt="block" class="hero-image responsive"></figure>` +
				`<p>A<img src="${src}" alt="inline" class="img-fluid responsive">B</p>`,
		);

		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${src}" alt="block" class="hero-image responsive"></figure>` +
				`<p>A<img src="${src}" alt="inline" class="img-fluid responsive">B</p>`,
		);
		await editor.destroy();
	});
});
