// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing, LinkUI } from '../src/index.js';

class FocusableEditorUI {
	readonly componentFactory: ComponentFactory;
	readonly view: { readonly element: HTMLElement; readonly editableView: { readonly element: HTMLElement } };

	constructor(editor: Editor) {
		this.componentFactory = new ComponentFactory(editor.locale);
		const shell = document.createElement('section');
		const editable = document.createElement('div');
		editable.contentEditable = 'true';
		editable.setAttribute('tabindex', '-1');
		shell.appendChild(editable);
		document.body.appendChild(shell);
		this.view = { element: shell, editableView: { element: editable } };
	}
}

class FocusableEditor extends Editor {
	readonly ui: FocusableEditorUI;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new FocusableEditorUI(this);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, LinkEditing, LinkUI],
	): Promise<FocusableEditor> {
		const editor = new FocusableEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}

	override async destroy(): Promise<void> {
		this.ui.view.element.remove();
		await super.destroy();
	}
}

describe('reverse row 22709 / quill#3779 link dialog focus return', () => {
	it('restores focus to the editable after cancelling the link dialog with Escape', async () => {
		const editor = await FocusableEditor.create();
		editor.setData('<p>Hello link</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 10)));
		});
		editor.commands.get('link')?.refresh();
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;
		const form = linkUI.formView;
		form.render();
		editor.ui.view.element.appendChild(form.element!);
		editor.ui.view.editableView.element.focus();

		linkUI.openDialog();
		await Promise.resolve();
		const input = form.element!.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		expect(document.activeElement).toBe(input);

		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

		expect(form.isOpen()).toBe(false);
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		await editor.destroy();
	});
});
