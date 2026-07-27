// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import {
	INVISIBLE_CHARACTERS_COMMAND,
	INVISIBLE_CHARACTERS_MARKER_CLASS,
	InvisibleCharactersEditing,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse rows 29953 and 29940 invisible-character overlay integrity', () => {
	it('row 29953: typing ordinary spaces while markers are visible never creates NBSP data', async () => {
		const editor = await TestEditor.create({}, [Paragraph, InvisibleCharactersEditing]);
		editor.setData('<p>alpha</p>');
		editor.execute(INVISIBLE_CHARACTERS_COMMAND);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText(' beta gamma', {}, paragraph, paragraph.maxOffset);
		});

		expect(editor.getData()).toBe('<p>alpha beta gamma</p>');
		expect(editor.getData()).not.toContain('&nbsp;');
		expect([...paragraph.getChildren()].map(node => node.toString()).join('')).not.toContain('\u00a0');
		await editor.destroy();
	});

	it('row 29940: replacing a selection containing highlighted NBSP leaves no marker state on replacement text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, InvisibleCharactersEditing]);
		editor.setData('<p>A&nbsp;B</p>');
		editor.ui.view.editableView.element.innerHTML = '<p>A\u00a0B</p>';
		editor.execute(INVISIBLE_CHARACTERS_COMMAND);
		expect(
			editor.ui.view.editableView.element.querySelectorAll(
				`.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="nbsp"]`,
			),
		).toHaveLength(1);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
			writer.remove(editor.model.selection.getFirstRange()!);
			writer.insertText('replacement', {}, paragraph, 0);
		});
		editor.ui.view.editableView.element.innerHTML = '<p>replacement</p>';
		(editor.plugins.get('InvisibleCharactersEditing') as InvisibleCharactersEditing).controller.refresh();

		expect(editor.getData()).toBe('<p>replacement</p>');
		expect(
			editor.ui.view.editableView.element.querySelectorAll(
				`.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="nbsp"]`,
			),
		).toHaveLength(0);
		expect(
			editor.ui.view.editableView.element.querySelector(`p .${INVISIBLE_CHARACTERS_MARKER_CLASS}`),
		).toBeNull();
		await editor.destroy();
	});
});
