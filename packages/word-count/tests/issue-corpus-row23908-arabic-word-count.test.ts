// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { countWords } from '../src/index.js';
import { Paragraph, TestEditor, WordCount } from './_helpers.js';

describe('issue corpus row 23908 / tinymce#1144', () => {
	it('counts Arabic words instead of dropping them from the word total', async () => {
		expect(countWords('مرحبا بالعالم', 'ar')).toBe(2);

		const editor = await TestEditor.create({ initialData: '<p>مرحبا بالعالم</p>' }, [Paragraph, WordCount]);
		const wordCount = editor.plugins.get('WordCount') as WordCount;
		expect(wordCount.words).toBe(2);
		await editor.destroy();
	});
});
