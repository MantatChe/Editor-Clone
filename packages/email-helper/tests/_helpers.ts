// SPDX-License-Identifier: MIT

import { Command, Editor, Plugin, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { EmailHelper } from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;

	constructor(locale: Editor['locale']) {
		this.componentFactory = new ComponentFactory(locale);
	}
}

export class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new HeadlessEditorUI(this.locale);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Table, EmailHelper],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export class NoopCommand extends Command {
	override execute(): void {}
}

export class UnsupportedCommandPlugin extends Plugin {
	static override readonly pluginName = 'UnsupportedCommandPlugin';

	override init(): void {
		this.editor.addCommand('sourceEditing', new NoopCommand());
		this.editor.addCommand('htmlEmbed', new NoopCommand());
	}
}

export { EmailHelper, Paragraph, Table };
