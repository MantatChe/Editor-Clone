// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { CodeBlock } from '../../code-block/src/index.js';
import Enter from '../../enter/src/enter.js';
import { TODO_LIST_COMMAND } from '../src/index.js';
import { TestEditor, TodoList } from './_helpers.js';

describe('issue corpus global row 7324 / reference-editor#5866', () => {
	it('does not crash when Enter is pressed in a todo item converted from a code block', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, CodeBlock, TodoList, Enter]);
		try {
			editor.setData('<pre><code class="language-javascript">first\nsecond</code></pre>');
			const codeBlock = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(codeBlock, 5)));
			editor.execute(TODO_LIST_COMMAND);

			expect(() => {
				editor.editing.view.fire(
					'keydown',
					new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
				);
			}).not.toThrow();
		} finally {
			await editor.destroy();
		}
	});
});
