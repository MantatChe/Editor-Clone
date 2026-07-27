// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { List } from '../../list/src/index.js';
import { model } from '@editor-clone/engine';
import { Undo, UndoTestEditor } from './_helpers.js';

const flush = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

describe('reverse Slate row 17221 / slate#1485', () => {
	it('undoing deletion restores every list item as a list item', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<ul><li>first</li><li>last</li></ul>' }, [
			List,
			Undo,
		]);
		const root = editor.model.getRoot('main')!;
		const original = editor.getData();

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
			writer.remove(writer.createRangeIn(root));
		});
		await flush();
		editor.execute('undo');
		await flush();

		expect(editor.getData()).toBe(original);
		const list = root.getChild(0) as model.Element;
		expect(list.name).toBe('list');
		expect(
			[...list.getChildren()].every(child => child instanceof model.Element && child.name === 'listItem'),
		).toBe(true);
		await editor.destroy();
	});
});
