// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { FontColorEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21763 / quill#2637', () => {
	it('applies color to the selected text without removing it', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Color this line</p>' }, [Paragraph, FontColorEditing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('fontColor', { value: '#ff0000' });

		expect(editor.getData()).toContain('Color this line');
		expect(editor.getData()).toContain('color: #ff0000');
		await editor.destroy();
	});
});
