// SPDX-License-Identifier: MIT

import Command from './command.js';

/**
 * Command delegating execution and enabled state to an ordered list of child commands.
 *
 * The command affects editor data when at least one registered child command does.
 */
export default class MultiCommand extends Command {
	private readonly _commands: Command[] = [];

	get commands(): readonly Command[] {
		return this._commands;
	}

	override get affectsData(): boolean {
		return this._commands.some(command => command.affectsData !== false);
	}

	registerChildCommand(command: Command): void {
		if (this._commands.includes(command)) return;
		command.editor = this.editor;
		this._commands.push(command);
		this.refresh();
	}

	unregisterChildCommand(command: Command): void {
		const index = this._commands.indexOf(command);
		if (index === -1) return;
		this._commands.splice(index, 1);
		this.refresh();
	}

	override execute(...args: unknown[]): unknown {
		for (const command of this._commands) {
			command.editor = this.editor;
			command.refresh();
			if (command.isEnabled) {
				return command.execute(...args);
			}
		}
		return undefined;
	}

	protected override _checkEnabled(): boolean {
		return this._commands.some(command => {
			command.editor = this.editor;
			command.refresh();
			return command.isEnabled;
		});
	}

	protected override _getValue(): unknown {
		const active = this._commands.find(command => command.isEnabled);
		return active?.value;
	}
}
