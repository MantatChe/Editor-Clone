// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Bold } from '@editor-clone/basic-styles';
import { Enter } from '@editor-clone/enter';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 28284 / tinymce#6299', () => {
	it('keeps a pending bold style on the new paragraph after Enter', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [ Paragraph, Bold, Enter, Typing ]);
		editor.execute('bold');

		const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', enter);
		const insert = new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true, bubbles: true });
		editor.editing.view.fire('beforeinput', insert);

		expect(enter.defaultPrevented).toBe(true);
		expect(insert.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p></p><p><strong>x</strong></p>');
		await editor.destroy();
	});
});
