// SPDX-License-Identifier: MIT

/**
 * Top-level plugin that wires together the editing logic, commands, and
 * keyboard shortcuts for find-and-replace.
 *
 * Usage:
 * ```ts
 * import { FindReplace } from '@editor-clone/find-replace';
 *
 * const editor = await ClassicEditor.create(element, {
 *   plugins: [FindReplace, ...],
 * });
 *
 * // Programmatic search
 * editor.execute('findReplace', { searchText: 'hello' });
 *
 * // Replace current match
 * editor.execute('replace', { replacement: 'world' });
 *
 * // Replace all
 * editor.execute('replaceAll', { searchText: 'hello', replacement: 'world' });
 * ```
 *
 * Keyboard shortcuts registered:
 * - `Ctrl+F` — execute `findReplace` (opens search / focuses search input)
 * - `Ctrl+H` — execute `findReplace` (opens search with replace panel)
 */

import { Plugin } from '@editor-clone/core';
import { priorities } from '@editor-clone/utils';
import FindReplaceEditing from './findreplaceediting.js';
import { FindCommand, ReplaceCommand, ReplaceAllCommand } from './findreplacecommand.js';

export default class FindReplace extends Plugin {
	static override readonly pluginName = 'FindReplace';
	static override readonly requires = [FindReplaceEditing];

	override init(): void {
		const editor = this.editor;

		// Register commands.
		editor.addCommand('findReplace', new FindCommand());
		editor.addCommand('replace', new ReplaceCommand());
		editor.addCommand('replaceAll', new ReplaceAllCommand());

		// Ctrl+F — trigger find.
		editor.keystrokes.set(
			'Ctrl+F',
			(_event, cancel) => {
				editor.execute('findReplace', { searchText: '' });
				cancel();
			},
			{ priority: priorities.high },
		);

		// Ctrl+H — trigger find (with replace intent; the UI plugin can
		// inspect the keystroke to open the replace panel).
		editor.keystrokes.set(
			'Ctrl+H',
			(_event, cancel) => {
				editor.execute('findReplace', { searchText: '' });
				cancel();
			},
			{ priority: priorities.high },
		);
	}
}
