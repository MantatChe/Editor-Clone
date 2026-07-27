// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	BLOCK_SELECTION_SELECTED_ATTRIBUTE,
	COPY_SELECTED_BLOCKS_COMMAND,
	CUT_SELECTED_BLOCKS_COMMAND,
	MOVE_SELECTED_BLOCKS_DOWN_COMMAND,
	MOVE_SELECTED_BLOCKS_TO_COMMAND,
	MOVE_SELECTED_BLOCKS_UP_COMMAND,
	SELECT_BLOCK_COMMAND,
	SELECT_NEXT_BLOCK_COMMAND,
	SELECT_PREVIOUS_BLOCK_COMMAND,
	getSelectedRootBlocks,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

function viewElement(editor: TestEditor, element: model.Element) {
	return editor.editing.mapper.toViewElement(element)!;
}

function beforeInput(editor: TestEditor, inputType: string): InputEvent {
	const event = new InputEvent('beforeinput', { inputType, cancelable: true, bubbles: true });
	editor.editing.view.fire('beforeinput', event);
	return event;
}

describe('BlockSelectionEditing', () => {
	it('selects a root-level block and marks only the editing view', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><h2>B</h2>' });

		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });

		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema).map(block => block.name)).toEqual([
			'heading2',
		]);
		expect(viewElement(editor, child(editor, 1)).getAttribute(BLOCK_SELECTION_SELECTED_ATTRIBUTE)).toBe('true');
		expect(editor.getData()).toBe('<p>A</p><h2>B</h2>');
		await editor.destroy();
	});

	it('clears stale native selection intent when commands create a block selection', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p><p>C</p>' });
		const viewDocument = editor.editing.view as unknown as {
			readonly userInitiatedSelection: boolean;
			_setUserInitiatedSelection(value: boolean): void;
		};

		viewDocument._setUserInitiatedSelection(true);
		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });

		expect(viewDocument.userInitiatedSelection).toBe(false);

		viewDocument._setUserInitiatedSelection(true);
		editor.execute(MOVE_SELECTED_BLOCKS_UP_COMMAND);

		expect(viewDocument.userInitiatedSelection).toBe(false);
		expect(editor.getData()).toBe('<p>B</p><p>A</p><p>C</p>');
		await editor.destroy();
	});

	it('owns non-pointer native selectionchange echoes while a block selection is active', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		const viewDocument = editor.editing.view as unknown as {
			readonly userInitiatedSelection: boolean;
			_setUserInitiatedSelection(value: boolean): void;
			fire(name: string, ...args: unknown[]): { stopped: boolean };
		};

		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });
		viewDocument._setUserInitiatedSelection(true);

		const echo = viewDocument.fire('selectionchange');

		expect(echo.stopped).toBe(true);
		expect(viewDocument.userInitiatedSelection).toBe(false);
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([child(editor, 1)]);

		viewDocument.fire('mousedown', new MouseEvent('mousedown', { bubbles: true }));
		viewDocument._setUserInitiatedSelection(true);
		const pointerSelection = viewDocument.fire('selectionchange');

		expect(pointerSelection.stopped).toBe(false);
		await editor.destroy();
	});

	it('moves block selection with previous/next commands across text blocks and widgets', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><pre><code>c</code></pre><p>Z</p>',
		});

		editor.execute(SELECT_BLOCK_COMMAND, { index: 0 });
		editor.execute(SELECT_NEXT_BLOCK_COMMAND);
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema).map(block => block.name)).toEqual([
			'image',
		]);
		editor.execute(SELECT_NEXT_BLOCK_COMMAND);
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema).map(block => block.name)).toEqual([
			'codeBlock',
		]);
		editor.execute(SELECT_PREVIOUS_BLOCK_COMMAND);
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema).map(block => block.name)).toEqual([
			'image',
		]);
		await editor.destroy();
	});

	it('refreshes adjacent block commands before handling keyboard shortcuts', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><p>B</p>',
		});
		const nextCommand = editor.commands.get(SELECT_NEXT_BLOCK_COMMAND)!;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(child(editor, 1), 'end'));
		});
		nextCommand.refresh();
		expect(nextCommand.isEnabled).toBe(false);

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(child(editor, 0), 'end'));
		});
		const event = new KeyboardEvent('keydown', {
			key: 'ArrowDown',
			altKey: true,
			shiftKey: true,
			cancelable: true,
		});

		expect(editor.keystrokes.press(event)).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema).map(block => block.name)).toEqual([
			'paragraph',
		]);
		await editor.destroy();
	});

	it('serializes selected blocks for copy and removes them for cut', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><table><tr><td><p>T</p></td></tr></table><p>Z</p>',
		});

		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });
		const copied = editor.execute(COPY_SELECTED_BLOCKS_COMMAND) as { html: string; text: string } | null;
		expect(copied?.html).toBe('<table><tr><td><p>T</p></td></tr></table>');
		expect(copied?.text).toBe('T');

		const cut = editor.execute(CUT_SELECTED_BLOCKS_COMMAND) as { html: string; text: string } | null;
		expect(cut?.html).toBe('<table><tr><td><p>T</p></td></tr></table>');
		expect(editor.getData()).toBe('<p>A</p><p>Z</p>');
		await editor.destroy();
	});

	it('moves selected blocks up and down while preserving block selection', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p><p>C</p>' });

		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });
		expect(editor.execute(MOVE_SELECTED_BLOCKS_UP_COMMAND)).toBe(true);

		expect(editor.getData()).toBe('<p>B</p><p>A</p><p>C</p>');
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([child(editor, 0)]);

		expect(editor.execute(MOVE_SELECTED_BLOCKS_DOWN_COMMAND)).toBe(true);

		expect(editor.getData()).toBe('<p>A</p><p>B</p><p>C</p>');
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([child(editor, 1)]);
		await editor.destroy();
	});

	it('moves a selected root-block range to an explicit root index', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p><p>C</p><p>D</p>' });

		editor.model.change(writer => {
			const mainRoot = root(editor);
			writer.setSelection(
				writer.createRange(writer.createPositionAt(mainRoot, 1), writer.createPositionAt(mainRoot, 3)),
			);
		});

		expect(editor.execute(MOVE_SELECTED_BLOCKS_TO_COMMAND, { index: 4 })).toBe(true);

		expect(editor.getData()).toBe('<p>A</p><p>D</p><p>B</p><p>C</p>');
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([
			child(editor, 2),
			child(editor, 3),
		]);
		await editor.destroy();
	});

	it('does not move selected blocks beyond document boundaries', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		const moveUp = editor.commands.get(MOVE_SELECTED_BLOCKS_UP_COMMAND)!;

		editor.execute(SELECT_BLOCK_COMMAND, { index: 0 });
		moveUp.refresh();

		expect(moveUp.isEnabled).toBe(false);
		expect((moveUp as { execute: () => boolean }).execute()).toBe(false);
		expect(editor.getData()).toBe('<p>A</p><p>B</p>');
		await editor.destroy();
	});

	it('owns beforeinput delete for selected blocks', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>Z</p>',
		});
		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });

		const event = beforeInput(editor, 'deleteContentBackward');

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>A</p><p>Z</p>');
		await editor.destroy();
	});

	it('writes selected-block clipboard data from copy/cut events', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });
		const setData = vi.fn();
		const copyEvent = {
			preventDefault: vi.fn(),
			clipboardData: { setData },
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('copy', copyEvent);

		expect(copyEvent.preventDefault).toHaveBeenCalledTimes(1);
		expect(setData).toHaveBeenCalledWith('text/html', '<p>B</p>');
		expect(setData).toHaveBeenCalledWith('text/plain', 'B');
		expect(editor.getData()).toBe('<p>A</p><p>B</p>');
		await editor.destroy();
	});

	it('does not compete with SelectAll root selection markers', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		editor.execute('selectAll');

		expect(editor.model.selection.containsEntireContent(root(editor))).toBe(true);
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([]);
		expect(viewElement(editor, child(editor, 0)).getAttribute(BLOCK_SELECTION_SELECTED_ATTRIBUTE)).toBeUndefined();
		await editor.destroy();
	});

	it('does not mark table-cell selections as root block selections', async () => {
		const editor = await TestEditor.create({
			initialData: '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>',
		});
		const table = child(editor, 0);
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(cell));
		});

		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([]);
		expect(viewElement(editor, table).getAttribute(BLOCK_SELECTION_SELECTED_ATTRIBUTE)).toBeUndefined();
		await editor.destroy();
	});
});
