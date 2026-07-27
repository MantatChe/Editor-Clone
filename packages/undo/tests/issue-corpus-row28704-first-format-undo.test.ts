// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Bold } from '@editor-clone/basic-styles';
import { Paragraph, Undo, UndoTestEditor } from './_helpers.js';

describe('issue corpus row 28704 / tinymce#7038', () => {
	it('records a first formatting edit so it can be undone', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>word</p>' }, [Paragraph, Bold, Undo]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p><strong>word</strong></p>');
		expect(editor.commands.get('undo')?.isEnabled).toBe(true);
		editor.execute('undo');
		expect(editor.getData()).toBe('<p>word</p>');
		await editor.destroy();
	});
});
