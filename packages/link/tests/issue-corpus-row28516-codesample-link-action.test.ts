// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { CodeBlock } from '../../code-block/src/index.js';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28516 / tinymce#6683', () => {
	it('does not offer link formatting inside a code sample', async () => {
		const editor = await TestEditor.create({}, [Paragraph, CodeBlock, LinkEditing]);
		editor.setData('<pre><code>const value = 1;</code></pre>');
		const codeBlock = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(codeBlock)));
		const command = editor.commands.get('link')!;
		command.refresh();
		editor.execute('link', { href: 'https://example.test' });
		expect(editor.getData()).not.toContain('href=');
		await editor.destroy();
	});
});
