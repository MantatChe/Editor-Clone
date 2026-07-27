// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { UndoTestEditor } from './_helpers.js';

const flush = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

describe('reverse Slate rows 17139–17140', () => {
	it('17140 / slate#1328: initialization does not create an undo entry', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>initial</p>' });
		await flush();

		expect(editor.commands.get('undo')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('17139 / slate#1327: undoing the last entry preserves redo availability', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.insertText('one', paragraph, 0));
		editor.model.change(writer => writer.insertText('two', paragraph, 'end'));
		await flush();

		editor.execute('undo');
		editor.execute('undo');
		await flush();

		expect(editor.getData()).toBe('<p></p>');
		expect(editor.commands.get('redo')?.isEnabled).toBe(true);
		await editor.destroy();
	});
});
