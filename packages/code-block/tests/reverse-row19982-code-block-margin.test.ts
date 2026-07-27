// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { getHighlightStyleSheet } from '../src/highlightstyles.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19982 / reference-editor#19982', () => {
	it('assigns an explicit vertical margin to code blocks instead of relying on browser defaults', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code>const value = 1;</code></pre>');
		const block = editor.editing.mapper.toViewElement(editor.model.getRoot('main')!.getChild(0)!);

		expect(block?.getAttribute('style')).toContain('margin:var(--editor-code-block-margin,.75rem 0)');
		expect(getHighlightStyleSheet()).toContain('margin: var(--editor-code-block-margin, 0.75rem 0)');
		await editor.destroy();
	});
});
