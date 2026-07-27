// SPDX-License-Identifier: MIT

import { Editor, Plugin, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { DocumentOutline } from '../src/index.js';

/**
 * Minimal plugin that registers `heading1`–`heading6` schemas and conversion,
 * so document-outline tests can work with heading model elements without
 * depending on the full heading package.
 */
export class TestHeadings extends Plugin {
	static override readonly pluginName = 'TestHeadings';
	static override readonly requires = [Paragraph];

	override init(): void {
		const editor = this.editor;
		for (let level = 1; level <= 6; level++) {
			const modelName = `heading${level}`;
			const viewName = `h${level}`;
			editor.model.schema.register(modelName, { inheritAllFrom: '$block' });

			editor.conversion.upcast.onElement(viewName, ({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return { name: modelName, children };
			});

			editor.conversion.for('dataDowncast').elementToElement({
				model: modelName,
				view: (_el, { writer }) => writer.createContainerElement(viewName),
			});
			editor.conversion.for('editingDowncast').elementToElement({
				model: modelName,
				view: (_el, { writer }) => writer.createContainerElement(viewName),
			});
		}
	}
}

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
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, TestHeadings, DocumentOutline],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}
