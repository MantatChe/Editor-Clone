// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { CodeBlock } from './_helpers.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { TypingTestEditor, mountViewObservers } from '../../typing/tests/_helpers.js';
import { dispatchInputEvent } from '../../typing/tests/inputevent-helper.js';

describe('Quill issue row 21706 / quill#2575', () => {
	it('types forward from offset zero in an empty code block', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<pre><code></code></pre>' }, [Paragraph, CodeBlock, Typing]);
		const block = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 0)));
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'Dog' });
			expect(editor.getData()).toBe('<pre><code class="language-plaintext">Dog</code></pre>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
