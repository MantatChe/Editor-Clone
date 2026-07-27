// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { view } from '@editor-clone/engine';
import { BlockQuote } from '../src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19158 / reference-editor#19158', () => {
	it('exposes a spoken label for the block quote editing container', async () => {
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote]);
		editor.setData('<blockquote><p>Quoted text</p></blockquote>');
		editor.editing.forceRender();
		const quote = editor.editing.view.getRoot('main')!.getChild(0) as view.ViewElement;

		expect(quote.name).toBe('blockquote');
		expect(quote.getAttribute('aria-label')).toBe('Block quote');
		await editor.destroy();
	});
});
