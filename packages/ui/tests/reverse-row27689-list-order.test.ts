// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ListView } from '../src/index.js';

describe('reverse row 27689 / tinymce#5203 list order accessibility', () => {
	it('exposes screen-reader item order on visible listbox options', () => {
		const list = new ListView(undefined, [
			{ label: 'Paragraph', value: 'paragraph' },
			{ label: 'Heading 1', value: 'heading1' },
			{ label: 'Heading 2', value: 'heading2' },
		]);
		list.render();

		expect(list.items.map(item => item.element?.getAttribute('aria-setsize'))).toEqual(['3', '3', '3']);
		expect(list.items.map(item => item.element?.getAttribute('aria-posinset'))).toEqual(['1', '2', '3']);

		list.destroy();
	});
});
