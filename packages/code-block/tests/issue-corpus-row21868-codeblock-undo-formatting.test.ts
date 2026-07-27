// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ItalicEditing } from '../../basic-styles/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { Undo } from '../../undo/src/index.js';
import { CodeBlock } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 21868 / quill#2753', () => {
	it('undoing a code-block toggle restores inline bold and italic attributes', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p><strong><i>formatted</i></strong></p>' },
			[Paragraph, BoldEditing, ItalicEditing, CodeBlock, Undo],
		);
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 9));
		});
		editor.execute('codeBlock');
		expect(editor.getData()).toContain('<pre>');

		editor.execute('undo');

		expect(editor.getData()).toBe('<p><em><strong>formatted</strong></em></p>');
		const restored = root.getChild(0) as model.Element;
		const text = restored.getChild(0) as model.Text;
		expect(text.hasAttribute('bold')).toBe(true);
		expect(text.hasAttribute('italic')).toBe(true);
		await editor.destroy();
	});
});
