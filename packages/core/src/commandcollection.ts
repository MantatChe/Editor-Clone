// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import type Command from './command.js';

/**
 * Registry of named editor commands.
 */
export default class CommandCollection implements Iterable<[string, Command]> {
	private readonly _commands = new Map<string, Command>();

	add(name: string, command: Command): void {
		if (this._commands.has(name)) {
			throw new EditorCloneError('core:command-duplicate', { name });
		}
		this._commands.set(name, command);
	}

	get(name: string): Command | undefined {
		const command = this._commands.get(name);
		// Public command lookup must not expose a value left stale between a
		// synchronous selection move and the editor's coalesced refresh
		// microtask. UI and integration code commonly reads state immediately
		// after placing the caret.
		command?.refresh();
		return command;
	}

	has(name: string): boolean {
		return this._commands.has(name);
	}

	execute(name: string, ...args: unknown[]): unknown {
		const command = this._commands.get(name);
		if (!command) {
			throw new EditorCloneError('core:command-not-found', { name });
		}
		command.refresh();
		if (!command.isEnabled) {
			return;
		}
		return command.execute(...args);
	}

	clear(): void {
		this._commands.clear();
	}

	*[Symbol.iterator](): Iterator<[string, Command]> {
		for (const entry of this._commands) {
			yield entry;
		}
	}
}
