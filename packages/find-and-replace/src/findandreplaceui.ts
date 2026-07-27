// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import type { model } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';
import { priorities, type Locale } from '@editor-clone/utils';
import FindAndReplaceEditing from './findandreplaceediting.js';
import FindAndReplaceFormView from './findandreplaceformview.js';

/** Registers toolbar find/replace balloon and Ctrl+F wiring. */
export default class FindAndReplaceUI extends Plugin {
	static override readonly pluginName = 'FindAndReplaceUI';
	static override readonly requires = [FindAndReplaceEditing];

	private _floatingForm: FindAndReplaceFormView | null = null;
	private readonly _forms = new Set<FindAndReplaceFormView>();

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const findCommand = editor.commands.get('find');
		const replaceCommand = editor.commands.get('replace');
		const replaceAllCommand = editor.commands.get('replaceAll');
		if (!ui || !findCommand || !replaceCommand || !replaceAllCommand) return;

		ui.componentFactory.add('findAndReplace', locale => {
			const form = this._createForm(locale);
			return form;
		});

		editor.keystrokes.set(
			'Ctrl+F',
			(_event, cancel) => {
				if (isSourceEditingActive(editor)) return false;
				this.openForm();
				cancel();
				return true;
			},
			{ priority: priorities.high },
		);
	}

	openForm(): void {
		if (isSourceEditingActive(this.editor)) return;
		const form = this._floatingForm ?? this._createFloatingForm();
		if (!form.element) form.render();
		if (form.element && !form.element.parentNode) {
			document.body.appendChild(form.element);
		}
		form.open();
	}

	override destroy(): void {
		for (const form of this._forms) form.destroy();
		this._forms.clear();
		this._floatingForm = null;
		super.destroy();
	}

	private _createFloatingForm(): FindAndReplaceFormView {
		const form = this._createForm(this.editor.locale);
		this._floatingForm = form;
		return form;
	}

	private _createForm(locale: Locale | undefined): FindAndReplaceFormView {
		const editor = this.editor;
		const findCommand = editor.commands.get('find');
		const replaceCommand = editor.commands.get('replace');
		const replaceAllCommand = editor.commands.get('replaceAll');
		const form = new FindAndReplaceFormView(locale);
		this._forms.add(form);
		if (findCommand) form.bind('value').to(findCommand, 'value');
		if (replaceCommand) form.bind('isReplaceEnabled').to(replaceCommand, 'isEnabled', value => value === true);
		if (replaceAllCommand) {
			form.bind('isReplaceAllEnabled').to(replaceAllCommand, 'isEnabled', value => value === true);
		}
		form.on('open', () => {
			const selectedText = selectedPlainText(editor.model.selection);
			if (selectedText) form.prefillFindText(selectedText);
		});

		const runFind = () => {
			if (editor.editing.view.isComposing) return;
			const values = form.getFormValues();
			editor.execute('find', {
				query: values.query,
				matchCase: values.matchCase,
				wholeWord: values.wholeWord,
				useRegex: values.useRegex,
			});
		};

		form.on('find', runFind);
		form.on('findNext', () => {
			if (editor.editing.view.isComposing) return;
			editor.execute('find', { query: form.getFormValues().query, direction: 'next' });
		});
		form.on('findPrevious', () => {
			if (editor.editing.view.isComposing) return;
			editor.execute('find', { query: form.getFormValues().query, direction: 'previous' });
		});
		form.on('replace', () => {
			if (editor.editing.view.isComposing) return;
			const values = form.getFormValues();
			editor.execute('replace', {
				query: values.query,
				replacement: values.replacement,
				matchCase: values.matchCase,
				wholeWord: values.wholeWord,
				useRegex: values.useRegex,
			});
		});
		form.on('replaceAll', () => {
			if (editor.editing.view.isComposing) return;
			const values = form.getFormValues();
			editor.execute('replaceAll', {
				query: values.query,
				replacement: values.replacement,
				matchCase: values.matchCase,
				wholeWord: values.wholeWord,
				useRegex: values.useRegex,
			});
		});

		return form;
	}
}

function selectedPlainText(selection: model.Selection): string {
	if (selection.isCollapsed) return '';
	let text = '';
	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type === 'text') text += step.item.data;
		}
	}
	return text;
}

function isSourceEditingActive(editor: {
	commands: { get(name: string): { readonly value: unknown } | undefined };
}): boolean {
	return editor.commands.get('sourceEditing')?.value === true;
}
