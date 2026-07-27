// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { UndoTestEditor } from './_helpers.js';

describe('reverse row 19168 / reference-editor#19168', () => {
	it('fires revert on both undo and redo commands', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		editor.model.change(writer => {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('x', paragraph, 0);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const undoRevert = vi.fn();
		const redoRevert = vi.fn();
		editor.commands.get('undo')!.on('revert', undoRevert);
		editor.commands.get('redo')!.on('revert', redoRevert);

		editor.execute('undo');
		editor.execute('redo');

		expect(undoRevert).toHaveBeenCalledTimes(1);
		expect(redoRevert).toHaveBeenCalledTimes(1);
		await editor.destroy();
	});
});
