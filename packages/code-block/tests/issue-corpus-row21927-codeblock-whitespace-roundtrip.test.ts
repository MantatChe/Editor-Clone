// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 21927 / quill#2830', () => {
	it('preserves indentation and repeated spaces in code-block data', async () => {
		const editor = await TestEditor.create({
			initialData: '<pre><code class="language-python">def f():\n    x  =  1\n    return x</code></pre>',
		});

		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = block.getChild(0) as model.Text;
		expect(text.data).toBe('def f():\n    x  =  1\n    return x');
		expect(editor.getData()).toBe(
			'<pre><code class="language-python">def f():\n    x  =  1\n    return x</code></pre>',
		);
		await editor.destroy();
	});
});
