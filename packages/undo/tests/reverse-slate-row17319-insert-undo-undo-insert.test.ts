// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { UndoTestEditor } from './_helpers.js';

const flushCommands = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

describe('Slate issue replay: row 17319 / slate#1673', () => {
	it('remains insertable after insert, undo, undo, insert', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.insertText('a', paragraph, 0));
		await flushCommands();
		editor.execute('undo');
		await flushCommands();
		editor.execute('undo');
		await flushCommands();

		expect(() =>
			editor.model.change(writer => {
				const currentParagraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
				writer.insertText('b', currentParagraph, 0);
			}),
		).not.toThrow();
		expect(editor.getData()).toBe('<p>b</p>');

		await editor.destroy();
	});
});
