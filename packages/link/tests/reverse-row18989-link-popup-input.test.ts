// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing, LinkUI } from '../src/index.js';

class PopupEditorUI {
	readonly componentFactory: ComponentFactory;
	readonly view: { readonly element: HTMLElement; readonly editableView: { readonly element: HTMLElement } };

	constructor(editor: Editor) {
		this.componentFactory = new ComponentFactory(editor.locale);
		const shell = document.createElement('section');
		const editable = document.createElement('div');
		editable.contentEditable = 'true';
		shell.append(editable);
		document.body.append(shell);
		this.view = { element: shell, editableView: { element: editable } };
	}
}

class PopupEditor extends Editor {
	readonly ui: PopupEditorUI;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new PopupEditorUI(this);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, LinkEditing, LinkUI],
	): Promise<PopupEditor> {
		const editor = new PopupEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}

	override async destroy(): Promise<void> {
		this.ui.view.element.remove();
		await super.destroy();
	}
}

describe('issue corpus row 18989', () => {
	it('keeps the link popup URL field focusable and editable', async () => {
		const editor = await PopupEditor.create();
		editor.setData('<p>link text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 9)));
		});
		editor.commands.get('link')?.refresh();

		const linkUI = editor.plugins.get('LinkUI') as LinkUI;
		linkUI.formView.render();
		editor.ui.view.element.append(linkUI.formView.element!);
		linkUI.openDialog();
		await Promise.resolve();

		const input = linkUI.formView.element!.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		input.value = 'https://example.com';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.focus();

		expect(document.activeElement).toBe(input);
		expect(input.value).toBe('https://example.com');
		await editor.destroy();
	});
});
