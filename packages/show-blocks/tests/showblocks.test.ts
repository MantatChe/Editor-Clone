// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Command, Plugin } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import {
	SHOW_BLOCKS_COMMAND,
	SHOW_BLOCKS_ICON,
	SHOW_BLOCKS_ROOT_CLASS,
	SHOW_BLOCKS_STYLE_ID,
	ShowBlocks,
	ShowBlocksEditing,
	getBlockLabelRules,
	installShowBlocksStyles,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

class FakeSourceEditingCommand extends Command {
	override execute(): void {
		this.set('value', !this.value);
	}
}

class FakeSourceEditing extends Plugin {
	static override readonly pluginName = 'FakeSourceEditing';

	override init(): void {
		this.editor.addCommand('sourceEditing', new FakeSourceEditingCommand());
	}
}

describe('installShowBlocksStyles', () => {
	it('installs CSS rules for semantic block labels', () => {
		installShowBlocksStyles();
		const style = document.getElementById(SHOW_BLOCKS_STYLE_ID);
		expect(style?.textContent).toContain('BLOCKQUOTE');
		expect(style?.textContent).toContain("content: 'H2'");
		expect(style?.textContent).toContain("content: 'TABLE'");
		expect(style?.textContent).toContain("content: 'IMAGE'");
		expect(style?.textContent).toContain("content: 'MEDIA'");
		expect(style?.textContent).toContain("content: 'FIELDSET'");
		expect(style?.textContent).toContain("content: 'LEGEND'");
		expect(style?.textContent).toContain("content: 'LI'");
		expect(style?.textContent).toContain('box-shadow: inset 0 0 0 1px');
		expect(style?.textContent).toContain('inset-inline-start: 0.15rem');
		expect(style?.textContent).toContain('[dir="rtl"] pre::before');
		expect(style?.textContent).toContain('.editor-table-cell > p:first-child');
		expect(style?.textContent).toContain(
			`.${SHOW_BLOCKS_ROOT_CLASS} p,\n.${SHOW_BLOCKS_ROOT_CLASS} .editor-paragraph`,
		);
		expect(style?.textContent).toContain(
			`.${SHOW_BLOCKS_ROOT_CLASS} li > p::before,\n.${SHOW_BLOCKS_ROOT_CLASS} .editor-list-item > p::before`,
		);
		expect(style?.textContent).toContain(
			`.${SHOW_BLOCKS_ROOT_CLASS} p::before,\n.${SHOW_BLOCKS_ROOT_CLASS} .editor-paragraph::before`,
		);
		expect(style?.textContent).toContain(`.${SHOW_BLOCKS_ROOT_CLASS} blockquote::before`);
		expect(style?.textContent).toContain(`.${SHOW_BLOCKS_ROOT_CLASS} .editor-table::before`);
		expect(style?.textContent).toContain(`.${SHOW_BLOCKS_ROOT_CLASS} .editor-image::before`);
		expect(style?.textContent).not.toContain('\np::before');
		expect(style?.textContent).not.toContain('\nblockquote::before');
		expect(style?.textContent).not.toContain('\n.editor-paragraph');
		expect(style?.textContent).not.toContain('\n.editor-heading2');
		expect(getBlockLabelRules().some(([, label]) => label === 'P')).toBe(true);
	});
});

describe('ShowBlocksEditing', () => {
	it('row 13163 / reference-editor#14342: exposes the toolbar icon from the package entry point', () => {
		expect(SHOW_BLOCKS_ICON).toContain('<svg');
		expect(SHOW_BLOCKS_ICON).toContain('viewBox="0 0 20 20"');
	});

	it('toggles the editing root class without changing serialized data', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ShowBlocksEditing]);
		editor.setData('<p>Intro</p>');

		const command = editor.commands.get(SHOW_BLOCKS_COMMAND);
		expect(command?.value).toBe(false);

		editor.execute(SHOW_BLOCKS_COMMAND);
		const root = editor.editing.view.getRoot('main');
		expect(root?.getAttribute('class') ?? '').toContain(SHOW_BLOCKS_ROOT_CLASS);
		expect(command?.value).toBe(true);
		expect(editor.getData()).toContain('Intro');

		editor.execute(SHOW_BLOCKS_COMMAND);
		expect(root?.getAttribute('class') ?? '').not.toContain(SHOW_BLOCKS_ROOT_CLASS);
		expect(command?.value).toBe(false);
		await editor.destroy();
	});

	it('row 13189 / reference-editor#14376: toggles show-blocks in a headless editing root without UI assumptions', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ShowBlocksEditing]);
		editor.setData('<p>Intro</p>');

		expect(() => editor.execute(SHOW_BLOCKS_COMMAND)).not.toThrow();
		expect(editor.editing.view.getRoot('main')?.getAttribute('class') ?? '').toContain(SHOW_BLOCKS_ROOT_CLASS);
		expect(editor.getData()).toBe('<p>Intro</p>');
		await editor.destroy();
	});

	it('row 13207 / reference-editor#14400: show-blocks command is off while source editing is active', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FakeSourceEditing, ShowBlocks]);
		const showBlocksCommand = editor.commands.get(SHOW_BLOCKS_COMMAND)!;
		const sourceCommand = editor.commands.get('sourceEditing')!;
		const button = editor.ui.componentFactory.create(SHOW_BLOCKS_COMMAND);
		button.render();

		editor.execute(SHOW_BLOCKS_COMMAND);
		expect(showBlocksCommand.value).toBe(true);
		expect(button.get('isOn')).toBe(true);

		sourceCommand.execute();
		showBlocksCommand.refresh();

		expect(showBlocksCommand.value).toBe(false);
		expect(showBlocksCommand.isEnabled).toBe(false);
		expect(button.get('isOn')).toBe(false);

		button.destroy();
		await editor.destroy();
	});

	it('row 13161 / reference-editor#14339: bootstraps the show blocks plugin with command and toolbar', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ShowBlocks]);
		expect(editor.commands.get(SHOW_BLOCKS_COMMAND)).toBeTruthy();
		const item = editor.ui.componentFactory.create(SHOW_BLOCKS_COMMAND);
		expect(item).toBeTruthy();
		await editor.destroy();
	});
});
