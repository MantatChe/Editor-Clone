// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { ListEditing } from '../../list/src/index.js';
import { ParagraphEditing, TestEditor, TextPartLanguage } from './_helpers.js';

const BLOCK_DIRECTION_ATTRIBUTE = 'blockDirection';
const BLOCK_DIRECTION_COMMAND = 'blockDirection';

describe('reverse exact repro row29964: applying RTL before or after a list keeps the list intact', () => {
	it('preserves RTL when three paragraphs are converted to a bulleted list', async () => {
		const editor = await createEditor();
		editor.setData('<p>one</p><p>two</p><p>three</p>');
		selectAllRootBlocks(editor);

		expect(editor.commands.get(BLOCK_DIRECTION_COMMAND)).toBeDefined();
		editor.execute(BLOCK_DIRECTION_COMMAND, { value: 'rtl' });
		editor.execute('bulletedList');

		expect(editor.getData()).toBe('<ul dir="rtl"><li>one</li><li>two</li><li>three</li></ul>');
		expectListDirection(editor, 'rtl');
		await editor.destroy();
	});

	it('applies RTL to an existing three-item bulleted list without breaking its structure', async () => {
		const editor = await createEditor();
		editor.setData('<p>one</p><p>two</p><p>three</p>');
		selectAllRootBlocks(editor);

		editor.execute('bulletedList');
		selectAllListItems(editor);
		editor.execute(BLOCK_DIRECTION_COMMAND, { value: 'rtl' });

		expect(editor.getData()).toBe('<ul dir="rtl"><li>one</li><li>two</li><li>three</li></ul>');
		expectListDirection(editor, 'rtl');
		await editor.destroy();
	});

	it('exposes an accessible block-direction control for LTR, RTL, and default direction', async () => {
		const editor = await createEditor();
		editor.setData('<p>one</p>');
		const command = editor.commands.get(BLOCK_DIRECTION_COMMAND);
		expect(command).toBeDefined();
		const executeSpy = vi.spyOn(command!, 'execute');

		expect(editor.ui.componentFactory.has(BLOCK_DIRECTION_COMMAND)).toBe(true);
		const dropdown = editor.ui.componentFactory.create(BLOCK_DIRECTION_COMMAND);
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>(
			'select[aria-label="Block direction"]',
		);
		expect(select).toBeTruthy();
		expect([...select!.options].map(option => option.value)).toEqual(['', 'ltr', 'rtl']);

		select!.value = 'rtl';
		select!.dispatchEvent(new Event('change'));
		expect(executeSpy).toHaveBeenCalledWith({ value: 'rtl' });
		await editor.destroy();
	});
});

async function createEditor(): Promise<TestEditor> {
	return TestEditor.create({}, [ParagraphEditing, ListEditing, TextPartLanguage]);
}

function selectAllRootBlocks(editor: TestEditor): void {
	const root = editor.model.getRoot('main')!;
	const first = root.getChild(0) as model.Element;
	const last = root.getChild(root.childCount - 1) as model.Element;
	editor.model.change(writer => {
		writer.setSelection(
			writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(last, 'end')),
		);
	});
}

function selectAllListItems(editor: TestEditor): void {
	const root = editor.model.getRoot('main')!;
	const list = root.getChild(0) as model.Element;
	const first = list.getChild(0) as model.Element;
	const last = list.getChild(list.childCount - 1) as model.Element;
	editor.model.change(writer => {
		writer.setSelection(
			writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(last, 'end')),
		);
	});
}

function expectListDirection(editor: TestEditor, direction: 'ltr' | 'rtl'): void {
	const root = editor.model.getRoot('main')!;
	const list = root.getChild(0) as model.Element;
	expect(list.name).toBe('list');
	expect(list.childCount).toBe(3);
	expect(list.getAttribute(BLOCK_DIRECTION_ATTRIBUTE)).toBe(direction);

	const viewList = editor.editing.conversion.mapper.toViewElement(list);
	expect(viewList?.getAttribute('dir')).toBe(direction);
	expect(viewList?.childCount).toBe(3);
}
