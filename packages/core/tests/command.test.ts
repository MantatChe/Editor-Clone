// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import Command from '../src/command.js';
import MultiCommand from '../src/multicommand.js';
import { TestEditor } from './_helpers.js';

class ToggleParagraphCommand extends Command {
	private _enabled = true;

	override execute(): void {
		this._enabled = !this._enabled;
	}

	protected override _checkEnabled(): boolean {
		return this._enabled;
	}
}

class ModelAwareCommand extends Command {
	protected override _checkEnabled(): boolean {
		const root = this.editor?.model.getRoot('main');
		return (root?.childCount ?? 0) > 0;
	}
}

class NonDataCommand extends Command {
	override get affectsData(): boolean {
		return false;
	}

	override execute(): void {}
}

describe('Command', () => {
	it('refreshes isEnabled on model change:data', async () => {
		const editor = await TestEditor.create();
		const command = new ModelAwareCommand();
		editor.addCommand('hasContent', command);

		expect(command.isEnabled).toBe(false);
		editor.setData('<p>x</p>');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.isEnabled).toBe(true);

		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.remove(writer.createRangeIn(root));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(command.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('forceDisabled stacks channels', async () => {
		const editor = await TestEditor.create();
		const command = new ToggleParagraphCommand();
		editor.addCommand('toggle', command);
		expect(command.isEnabled).toBe(true);

		command.forceDisabled('ui');
		expect(command.isEnabled).toBe(false);

		command.forceDisabled('readonly');
		expect(command.isEnabled).toBe(false);

		command.clearForceDisabled('ui');
		expect(command.isEnabled).toBe(false);

		command.clearForceDisabled('readonly');
		expect(command.isEnabled).toBe(true);
		await editor.destroy();
	});

	it('execute runs through editor.commands', async () => {
		const editor = await TestEditor.create();
		let executed = 0;
		class CountCommand extends Command {
			override execute(): void {
				executed++;
			}
		}
		editor.addCommand('count', new CountCommand());
		editor.execute('count');
		expect(executed).toBe(1);
		await editor.destroy();
	});

	it('refreshes stale command state before execute', async () => {
		const editor = await TestEditor.create();
		const command = new ModelAwareCommand();
		let executed = 0;
		command.execute = () => {
			executed++;
		};
		editor.addCommand('hasContent', command);
		expect(command.isEnabled).toBe(false);

		editor.setData('<p>x</p>');
		editor.execute('hasContent');

		expect(executed).toBe(1);
		await editor.destroy();
	});

	it('row 10675 / reference-editor#10671 exposes whether a command affects editor data', async () => {
		const editor = await TestEditor.create();
		const dataCommand = new ToggleParagraphCommand();
		const selectionCommand = new NonDataCommand();

		editor.addCommand('dataCommand', dataCommand);
		editor.addCommand('selectionCommand', selectionCommand);

		expect(dataCommand.affectsData).toBe(true);
		expect(selectionCommand.affectsData).toBe(false);

		await editor.destroy();
	});

	it('row 10676 / reference-editor#10672 derives MultiCommand#affectsData from child commands', async () => {
		const editor = await TestEditor.create();
		const multi = new MultiCommand();
		const dataCommand = new ToggleParagraphCommand();
		const selectionCommand = new NonDataCommand();

		editor.addCommand('multi', multi);
		multi.registerChildCommand(selectionCommand);
		expect(multi.affectsData).toBe(false);

		multi.registerChildCommand(dataCommand);
		expect(multi.affectsData).toBe(true);

		multi.unregisterChildCommand(dataCommand);
		expect(multi.affectsData).toBe(false);

		await editor.destroy();
	});
});
