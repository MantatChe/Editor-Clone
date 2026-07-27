// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Clipboard } from '../src/index.js';
import { CodeBlock } from '../../code-block/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { TestEditor } from '../../code-block/tests/_helpers.js';

function plainPaste(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 29465 / tinymce#9017 code-block paste whitespace', () => {
	it('keeps consecutive spaces as ordinary spaces when pasting into a code block', async () => {
		const editor = await TestEditor.create({}, [Paragraph, CodeBlock, Clipboard]);
		editor.setData('<pre><code class="language-plaintext">start</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 'end')));

		editor.editing.view.fire('paste', plainPaste('4    spaces'));

		expect(editor.getData()).toBe('<pre><code class="language-plaintext">start4    spaces</code></pre>');
		expect(editor.getData()).not.toContain('&nbsp;');
		await editor.destroy();
	});
});
