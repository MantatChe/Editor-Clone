// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import Command from '../src/command.js';
import CommandCollection from '../src/commandcollection.js';

class NoopCommand extends Command {
	override execute(): void {}
}

class RefreshAwareCommand extends Command {
	canRun = false;
	executed = 0;

	override execute(): void {
		this.executed++;
	}

	protected override _checkEnabled(): boolean {
		return this.canRun;
	}
}

describe('CommandCollection', () => {
	it('registers and retrieves commands', () => {
		const collection = new CommandCollection();
		const command = new NoopCommand();
		collection.add('noop', command);
		expect(collection.get('noop')).toBe(command);
		expect(collection.has('noop')).toBe(true);
	});

	it('execute throws for unknown command', () => {
		const collection = new CommandCollection();
		expect(() => collection.execute('missing')).toThrow(EditorCloneError);
	});

	it('refreshes a command before checking whether it can execute', () => {
		const collection = new CommandCollection();
		const command = new RefreshAwareCommand();
		collection.add('refreshAware', command);
		command.refresh();
		expect(command.isEnabled).toBe(false);

		command.canRun = true;
		collection.execute('refreshAware');

		expect(command.executed).toBe(1);
		expect(command.isEnabled).toBe(true);
	});

	it('iterates registered commands', () => {
		const collection = new CommandCollection();
		collection.add('a', new NoopCommand());
		collection.add('b', new NoopCommand());
		expect([...collection].map(([name]) => name)).toEqual(['a', 'b']);
	});
});
