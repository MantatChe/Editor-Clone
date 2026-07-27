// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function dragEvent(): DragEvent {
	const values = new Map<string, string>();
	const dataTransfer = {
		getData: (type: string) => values.get(type) ?? '',
		setData: (type: string, value: string) => values.set(type, value),
		types: [],
		files: Object.assign([], { item: () => null, length: 0 }),
		effectAllowed: 'copyMove',
		dropEffect: 'move',
	};
	return {
		preventDefault: vi.fn(),
		dataTransfer,
	} as unknown as DragEvent;
}

describe('Quill issue row 21651 / quill#2518', () => {
	it('drops formatted text without losing the target caret or throwing', async () => {
		const editor = await TestEditor.create({ initialData: '<p><strong>Formatted</strong> text</p><p>Target</p>' }, [
			Paragraph,
			BoldEditing,
			Clipboard,
		]);
		const root = editor.model.getRoot('main')!;
		const source = root.getChild(0) as model.Element;
		const target = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(source)));
		const dragStart = dragEvent();
		editor.editing.view.fire('dragstart', dragStart);

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(target, 0)));
		const drop = dragEvent();
		(drop as unknown as { dataTransfer: DataTransfer }).dataTransfer =
			(dragStart as unknown as { dataTransfer: DataTransfer }).dataTransfer;
		editor.editing.view.fire('drop', drop);

		expect(editor.getData()).toBe('<p></p><p><strong>Formatted</strong> textTarget</p>');
		await editor.destroy();
	});
});
