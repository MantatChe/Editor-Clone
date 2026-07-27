// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import Command from '../src/command.js';
import { TestEditor } from './_helpers.js';

class RecordingCommand extends Command {
	executed = 0;

	override execute(): void {
		this.executed++;
	}

	protected override _checkEnabled(): boolean {
		return true;
	}
}

function keyEvent(key: string, ctrlKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true });
}

describe('EditingKeystrokeHandler', () => {
	it('dispatches a registered command on keystroke', async () => {
		const editor = await TestEditor.create();
		const command = new RecordingCommand();
		editor.addCommand('bold', command);
		editor.keystrokes.set('Ctrl+B', { commandName: 'bold' });

		const handled = editor.keystrokes.press(keyEvent('b'));
		expect(handled).toBe(true);
		expect(command.executed).toBe(1);
		await editor.destroy();
	});

	it('does not dispatch when command is disabled', async () => {
		const editor = await TestEditor.create();
		const command = new RecordingCommand();
		editor.addCommand('bold', command);
		command.forceDisabled('test');
		editor.keystrokes.set('Ctrl+B', { commandName: 'bold' });

		expect(editor.keystrokes.press(keyEvent('b'))).toBe(false);
		expect(command.executed).toBe(0);
		await editor.destroy();
	});

	it('supports custom callback bindings', async () => {
		const editor = await TestEditor.create();
		const callback = vi.fn();
		editor.keystrokes.set('Ctrl+K', callback);
		editor.keystrokes.press(keyEvent('k'));
		expect(callback).toHaveBeenCalled();
		await editor.destroy();
	});

	it('row 11369 / reference-editor#11641: supports Ctrl punctuation keystroke callbacks', async () => {
		const editor = await TestEditor.create();
		const handled: string[] = [];
		for (const key of ['.', ',', '[', ']']) {
			editor.keystrokes.set(`Ctrl+${key}`, () => {
				handled.push(key);
			});
			expect(editor.keystrokes.press(keyEvent(key))).toBe(true);
		}
		editor.keystrokes.set('Ctrl+Shift+.', () => {
			handled.push('Shift+.');
		});
		expect(
			editor.keystrokes.press(
				new KeyboardEvent('keydown', { key: '.', ctrlKey: true, shiftKey: true, bubbles: true }),
			),
		).toBe(true);
		expect(handled).toEqual(['.', ',', '[', ']', 'Shift+.']);
		await editor.destroy();
	});

	it('row 10920 / reference-editor#11004: supports command-name keystroke callbacks with options', async () => {
		const editor = await TestEditor.create();
		const command = new RecordingCommand();
		const lowerPriorityCallback = vi.fn(() => true);
		editor.addCommand('bold', command);

		editor.keystrokes.set('Ctrl+B', lowerPriorityCallback, { priority: 'low' });
		editor.keystrokes.set('Ctrl+B', 'bold', { priority: 'high' });

		const event = keyEvent('b');
		expect(editor.keystrokes.press(event)).toBe(true);
		expect(command.executed).toBe(1);
		expect(lowerPriorityCallback).not.toHaveBeenCalled();
		await editor.destroy();
	});

	it('row 14346 / reference-editor#16191: command-name shortcuts override built-in high-priority shortcuts by default', async () => {
		const editor = await TestEditor.create();
		const command = new RecordingCommand();
		const builtInShortcut = vi.fn(() => true);
		editor.addCommand('link', command);

		editor.keystrokes.set('Ctrl+L', builtInShortcut, { priority: 'high' });
		editor.keystrokes.set('Ctrl+L', 'link');

		const event = keyEvent('l');
		expect(editor.keystrokes.press(event)).toBe(true);
		expect(command.executed).toBe(1);
		expect(builtInShortcut).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(true);
		await editor.destroy();
	});
});
