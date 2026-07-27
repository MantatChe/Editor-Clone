// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter, enterBlock } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 3054 / reference-editor#4562', () => {
	it('does not carry bold into the next paragraph after toggling it off', async () => {
		const editor = await TestEditor.create({ initialData: '<p><strong>bold</strong></p>' }, [Paragraph, BoldEditing, Enter]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute('bold');
		enterBlock(editor, { inputType: 'insertParagraph', inputKey: 'Enter' });

		const nextParagraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(nextParagraph.hasAttribute('bold')).toBe(false);
		expect(editor.model.selection.getAttribute('bold')).toBe(false);
		expect(editor.getData()).toBe('<p><strong>bold</strong></p><p></p>');
		await editor.destroy();
	});
});
