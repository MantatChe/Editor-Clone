// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 3816 / reference-editor#532', () => {
	it('exits and removes an empty block quote on Enter', async () => {
		const editor = await TestEditor.create({ initialData: '<blockquote><p></p></blockquote>' });
		const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const paragraph = quote.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		const event = new InputEvent('beforeinput', { inputType: 'insertParagraph', bubbles: true, cancelable: true });
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p></p>');
		expect(editor.model.getRoot('main')!.getChild(0)?.name).toBe('paragraph');
		await editor.destroy();
	});
});
