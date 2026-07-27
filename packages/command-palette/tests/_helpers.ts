// SPDX-License-Identifier: MIT

import { Command, Editor, Plugin, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import { CommandPalette, CommandPaletteRegistry } from '../src/index.js';

class HeadlessEditorUI {
	readonly componentFactory: ComponentFactory;
	readonly view: {
		readonly element: HTMLElement;
		readonly editableView: { readonly element: HTMLElement };
	};

	constructor(locale: Editor['locale'], container: HTMLElement) {
		this.componentFactory = new ComponentFactory(locale);
		const editable = document.createElement('div');
		editable.setAttribute('contenteditable', 'true');
		editable.setAttribute('data-editor-clone-editable', 'true');
		container.appendChild(editable);
		this.view = { element: container, editableView: { element: editable } };
	}
}

export class CountingCommand extends Command {
	count = 0;
	lastArgs: readonly unknown[] = [];

	constructor(private readonly _enabled = true) {
		super();
	}

	override execute(...args: unknown[]): void {
		this.count++;
		this.lastArgs = args;
	}

	protected override _checkEnabled(): boolean {
		return this._enabled;
	}
}

export class TestCommandsPlugin extends Plugin {
	static override readonly pluginName = 'CommandPaletteTestCommands';

	override init(): void {
		this.editor.addCommand('bold', new CountingCommand());
		this.editor.addCommand('heading', new CountingCommand());
		this.editor.addCommand('insertTable', new CountingCommand());
		this.editor.addCommand('blockQuote', new CountingCommand());
		this.editor.addCommand('disabledAction', new CountingCommand(false));
	}
}

export class ContributedActionsPlugin extends Plugin {
	static override readonly pluginName = 'CommandPaletteContributedActions';
	static override readonly requires = [CommandPaletteRegistry];

	override afterInit(): void {
		const registry = this.editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;
		registry.add({
			id: 'plugin:explain-selection',
			label: 'Explain selection',
			group: 'Plugin',
			keywords: ['ai', 'selected text'],
			feature: 'plugins',
			priority: 400,
			execute: editor => editor.set('testContributionExecuted', true),
		});
	}
}

export class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;
	readonly testContainer: HTMLElement;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.testContainer = document.createElement('section');
		document.body.appendChild(this.testContainer);
		this.ui = new HeadlessEditorUI(this.locale, this.testContainer);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [TestCommandsPlugin, ContributedActionsPlugin, CommandPalette],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}

	override async destroy(): Promise<void> {
		await super.destroy();
		this.testContainer.remove();
	}
}
