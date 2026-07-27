// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { TestEditor, SelectAll } from './_helpers.js';

function keyEvent(key: string, ctrlKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true });
}

describe('SelectAll', () => {
	it('registers the selectAll command and Ctrl+A keystroke', async () => {
		const editor = await TestEditor.create({ initialData: '<p>alpha</p><p>beta</p>' });

		expect(editor.commands.has('selectAll')).toBe(true);
		expect(editor.keystrokes.press(keyEvent('a'))).toBe(true);
		expect(editor.model.selection.containsEntireContent(editor.model.getRoot('main')!)).toBe(true);

		await editor.destroy();
	});

	it('treats Cmd+A as selectAll on macOS through the public keystroke handler', async () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		const editor = await TestEditor.create({ initialData: '<p>alpha</p><p>beta</p>' });
		const event = new KeyboardEvent('keydown', {
			key: 'a',
			metaKey: true,
			bubbles: true,
			cancelable: true,
		});

		try {
			expect(editor.keystrokes.press(event)).toBe(true);
			expect(event.defaultPrevented).toBe(true);
			expect(editor.model.selection.containsEntireContent(editor.model.getRoot('main')!)).toBe(true);
		} finally {
			vi.unstubAllGlobals();
			await editor.destroy();
		}
	});

	it('treats explicit Meta+A as selectAll when the browser platform is not macOS', async () => {
		vi.stubGlobal('navigator', { platform: 'Linux x86_64' });
		const editor = await TestEditor.create({ initialData: '<p>alpha</p><p>beta</p>' });
		const event = new KeyboardEvent('keydown', {
			key: 'a',
			metaKey: true,
			bubbles: true,
			cancelable: true,
		});

		try {
			expect(editor.keystrokes.press(event)).toBe(true);
			expect(event.defaultPrevented).toBe(true);
			expect(editor.model.selection.containsEntireContent(editor.model.getRoot('main')!)).toBe(true);
		} finally {
			vi.unstubAllGlobals();
			await editor.destroy();
		}
	});

	it('selects the entire editable root through the public command', async () => {
		const editor = await TestEditor.create({ initialData: '<p>alpha</p><p>beta</p>' });

		editor.execute('selectAll');

		const root = editor.model.getRoot('main')!;
		const range = editor.model.selection.getFirstRange();
		expect(range?.start.parent).toBe(root);
		expect(range?.start.offset).toBe(0);
		expect(range?.end.parent).toBe(root);
		expect(range?.end.offset).toBe(root.maxOffset);
		expect(editor.model.selection.containsEntireContent(root)).toBe(true);

		await editor.destroy();
	});

	it('row 10649 / reference-editor#10635 keeps selectAll enabled in read-only mode because it only changes selection', async () => {
		const editor = await TestEditor.create({ initialData: '<p>alpha</p><p>beta</p>' });
		const command = editor.commands.get('selectAll')!;

		editor.isReadOnly = true;
		command.refresh();

		expect(command.isEnabled).toBe(true);
		editor.execute('selectAll');
		expect(editor.model.selection.containsEntireContent(editor.model.getRoot('main')!)).toBe(true);

		await editor.destroy();
	});

	it('does not select a single empty placeholder paragraph', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const command = editor.commands.get('selectAll');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		command?.refresh();
		const event = keyEvent('a');

		expect(command?.isEnabled).toBe(false);
		expect(editor.keystrokes.press(event)).toBe(false);
		expect(event.defaultPrevented).toBe(false);
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		expect(editor.model.selection.getSelectedElement()).toBeNull();

		await editor.destroy();
	});

	it('does not cancel Ctrl+A when the root is empty and the command is disabled', async () => {
		const editor = await TestEditor.create({}, [SelectAll]);
		const command = editor.commands.get('selectAll');
		const event = keyEvent('a');
		const before = editor.model.selection.getFirstRange();

		expect(command?.isEnabled).toBe(false);
		expect(editor.keystrokes.press(event)).toBe(false);
		expect(event.defaultPrevented).toBe(false);
		expect(editor.model.selection.getFirstRange()?.start.offset).toBe(before?.start.offset);
		expect(editor.model.selection.getFirstRange()?.end.offset).toBe(before?.end.offset);
		expect(editor.model.getRoot('main')!.isEmpty).toBe(true);

		await editor.destroy();
	});
});
