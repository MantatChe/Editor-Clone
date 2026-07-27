// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7381 / reference-editor#5924', () => {
	it('detects the language when the code element has additional classes', async () => {
		const editor = await TestEditor.create();
		try {
			editor.setData('<pre><code class="language-javascript line-numbers">const value = 1;</code></pre>');
			const block = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 'end')));

			const dropdown = editor.ui.componentFactory.create('codeBlock');
			dropdown.render();
			const select = dropdown.element?.querySelector<HTMLSelectElement>('select[aria-label="Code block language"]');
			expect(select?.value).toBe('javascript');
			expect(select?.selectedOptions[0]?.textContent).toBe('JavaScript');
		} finally {
			await editor.destroy();
		}
	});
});
