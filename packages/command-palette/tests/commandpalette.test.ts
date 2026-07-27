// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	CommandPaletteRegistry,
	CommandPaletteUI,
	filterCommandPaletteActions,
	readCommandPaletteConfig,
} from '../src/index.js';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { CountingCommand, TestEditor } from './_helpers.js';

async function flush(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
}

function key(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('CommandPaletteRegistry', () => {
	it('normalizes config and filters ranked actions', async () => {
		expect(readCommandPaletteConfig(false)).toBe(false);
		expect(readCommandPaletteConfig({ enabled: false })).toEqual({ enabled: false });

		const editor = await TestEditor.create();
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;
		const actions = registry.resolveActions();
		const results = filterCommandPaletteActions(actions, 'b', 10);

		expect(results[0]!.action.label).toBe('Bold');
		expect(results.some(result => result.action.label === 'Block quote')).toBe(true);
		await editor.destroy();
	});

	it('merges built-in, plugin, and config actions while honoring feature flags', async () => {
		const editor = await TestEditor.create({
			commandPalette: {
				featureFlags: { plugins: false },
				actions: [
					{
						id: 'config:visible',
						label: 'Configured action',
						keywords: ['host'],
						execute: target => target.set('configuredActionExecuted', true),
					},
				],
			},
		});
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;
		const labels = registry.resolveActions().map(action => action.label);

		expect(labels).toContain('Configured action');
		expect(labels).not.toContain('Explain selection');

		const configAction = registry.search('host', 1)[0]!.action;
		configAction.execute();
		expect(editor.get('configuredActionExecuted')).toBe(true);
		await editor.destroy();
	});

	it('resolves built-in action labels through the configured zh-CN catalog', async () => {
		const editor = await TestEditor.create({ language: createUiLanguageConfig('zh-CN') });
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;
		const result = registry.search('加粗', 1)[0]!.action;

		expect(result.id).toBe('command:bold');
		expect(result.label).toBe('加粗');
		expect(result.group).toBe('格式');
		await editor.destroy();
	});

	it('removes absent command actions and exposes disabled command state', async () => {
		const editor = await TestEditor.create();
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;
		registry.add({ id: 'command:missing', label: 'Missing command', commandName: 'notRegistered' });
		registry.add({ id: 'command:disabledAction', label: 'Disabled action', commandName: 'disabledAction' });

		const actions = registry.resolveActions();
		expect(actions.find(action => action.label === 'Missing command')).toBeUndefined();
		expect(actions.find(action => action.label === 'Disabled action')?.isEnabled).toBe(false);
		await editor.destroy();
	});
});

describe('CommandPaletteUI', () => {
	it('opens with Ctrl+K, searches actions, executes the selected command, and restores focus', async () => {
		const editor = await TestEditor.create();
		editor.ui.view.editableView.element.focus();
		const plugin = editor.plugins.get(CommandPaletteUI) as CommandPaletteUI;

		const event = key('k', { ctrlKey: true });
		expect(editor.keystrokes.press(event)).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		await flush();

		const palette = editor.testContainer.querySelector<HTMLElement>('[data-editor-clone-command-palette="true"]')!;
		expect(palette).toBeTruthy();
		expect(palette.hidden).toBe(false);
		expect(plugin.view?.state.resultCount).toBeGreaterThan(0);
		expect(document.activeElement).toBe(plugin.view?.inputElement);

		plugin.view!.setQuery('bold');
		await flush();
		expect(palette.getAttribute('data-editor-clone-command-palette-active')).toBe('command:bold');
		plugin.view!.inputElement!.dispatchEvent(key('Enter'));
		await flush();

		const bold = editor.commands.get('bold') as CountingCommand;
		expect(bold.count).toBe(1);
		expect(palette.hidden).toBe(true);
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		await editor.destroy();
	});

	it('supports arrow navigation and plugin-contributed actions', async () => {
		const editor = await TestEditor.create();
		const plugin = editor.plugins.get(CommandPaletteUI) as CommandPaletteUI;
		expect(plugin.open()).toBe(true);
		plugin.view!.setQuery('selection');
		await flush();

		const input = plugin.view!.inputElement!;
		input.dispatchEvent(key('ArrowDown'));
		input.dispatchEvent(key('ArrowUp'));
		input.dispatchEvent(key('Enter'));
		await flush();

		expect(editor.get('testContributionExecuted')).toBe(true);
		await editor.destroy();
	});

	it('executes built-in command arguments for block conversion and insertion actions', async () => {
		const editor = await TestEditor.create();
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;

		registry.search('heading 2', 1)[0]!.action.execute();
		const heading = editor.commands.get('heading') as CountingCommand;
		expect(heading.lastArgs).toEqual([{ value: 'heading2' }]);

		registry.search('2x2 table', 1)[0]!.action.execute();
		const table = editor.commands.get('insertTable') as CountingCommand;
		expect(table.lastArgs).toEqual([{ rows: 2, columns: 2 }]);
		await editor.destroy();
	});

	it('closes on Escape and stays closed while composing', async () => {
		const editor = await TestEditor.create();
		const plugin = editor.plugins.get(CommandPaletteUI) as CommandPaletteUI;
		editor.ui.view.editableView.element.focus();
		expect(plugin.open()).toBe(true);
		plugin.view!.inputElement!.dispatchEvent(key('Escape'));
		await flush();
		expect(plugin.view!.isOpen).toBe(false);
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(true);
		expect(plugin.open()).toBe(false);
		expect(plugin.view!.isOpen).toBe(false);
		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(false);
		await editor.destroy();
	});
});
