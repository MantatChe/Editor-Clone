// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import {
	INVISIBLE_CHARACTERS_COMMAND,
	INVISIBLE_CHARACTERS_LAYER_CLASS,
	INVISIBLE_CHARACTERS_MARKER_CLASS,
	INVISIBLE_CHARACTERS_ROOT_CLASS,
	INVISIBLE_CHARACTERS_STYLE_ID,
	InvisibleCharacters,
	InvisibleCharactersEditing,
	collectInvisibleCharacterMarkers,
	getInvisibleCharacterRules,
	installInvisibleCharactersStyles,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('collectInvisibleCharacterMarkers', () => {
	it('finds spaces, tabs, hard breaks, paragraph marks, and zero-width characters', () => {
		const root = document.createElement('div');
		root.innerHTML = '<p>A B\tC\u200bD\u00a0E<br>F</p>';

		const markers = collectInvisibleCharacterMarkers(root);
		expect(markers.map(marker => marker.kind)).toEqual([
			'space',
			'tab',
			'zwsp',
			'nbsp',
			'hardBreak',
			'paragraphEnd',
		]);
		expect(markers.find(marker => marker.kind === 'space')?.symbol).toBe('·');
		expect(markers.find(marker => marker.kind === 'hardBreak')?.symbol).toBe('↵');
		expect(markers.find(marker => marker.kind === 'paragraphEnd')?.symbol).toBe('¶');
		expect(getInvisibleCharacterRules().get('\u200b')?.label).toBe('Zero width space');
	});

	it('does not scan previously rendered overlay layers', () => {
		const root = document.createElement('div');
		root.innerHTML = `<p>A B</p><div class="${INVISIBLE_CHARACTERS_LAYER_CLASS}"><span>ignored space</span></div>`;

		const markers = collectInvisibleCharacterMarkers(root);
		expect(markers.map(marker => marker.kind)).toEqual(['space', 'paragraphEnd']);
	});
});

describe('installInvisibleCharactersStyles', () => {
	it('installs CSS rules scoped to the editing-only root class', () => {
		installInvisibleCharactersStyles();
		const style = document.getElementById(INVISIBLE_CHARACTERS_STYLE_ID);
		expect(style?.textContent).toContain(`.${INVISIBLE_CHARACTERS_ROOT_CLASS}`);
		expect(style?.textContent).toContain(`.${INVISIBLE_CHARACTERS_LAYER_CLASS}`);
		expect(style?.textContent).toContain(`.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="paragraphEnd"]`);
		expect(style?.textContent).not.toContain('body .editor-invisible-characters');
	});
});

describe('InvisibleCharactersEditing', () => {
	it('toggles overlays without changing serialized data or model selection offsets', async () => {
		const editor = await TestEditor.create({}, [Paragraph, InvisibleCharactersEditing]);
		editor.setData('<p>A B</p>');
		editor.model.change(writer => {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		const initialPosition = editor.model.selection.getFirstPosition();
		editor.ui.view.editableView.element.innerHTML = '<p>A B<br>C\u200bD</p>';

		const command = editor.commands.get(INVISIBLE_CHARACTERS_COMMAND);
		expect(command?.value).toBe(false);

		editor.execute(INVISIBLE_CHARACTERS_COMMAND);
		const root = editor.editing.view.getRoot('main');
		expect(root?.getAttribute('class') ?? '').toContain(INVISIBLE_CHARACTERS_ROOT_CLASS);
		expect(editor.ui.view.editableView.element.classList.contains(INVISIBLE_CHARACTERS_ROOT_CLASS)).toBe(true);
		expect(command?.value).toBe(true);
		expect(editor.getData()).toBe('<p>A B</p>');
		expect(editor.model.selection.getFirstPosition().offset).toBe(initialPosition.offset);

		const markerKinds = Array.from(
			editor.ui.view.editableView.element.querySelectorAll<HTMLElement>(`.${INVISIBLE_CHARACTERS_MARKER_CLASS}`),
		).map(element => element.dataset.kind);
		expect(markerKinds).toEqual(['space', 'hardBreak', 'zwsp', 'paragraphEnd']);
		expect(
			editor.ui.view.editableView.element
				.querySelector(`.${INVISIBLE_CHARACTERS_LAYER_CLASS}`)
				?.getAttribute('contenteditable'),
		).toBe('false');

		editor.execute(INVISIBLE_CHARACTERS_COMMAND);
		expect(root?.getAttribute('class') ?? '').not.toContain(INVISIBLE_CHARACTERS_ROOT_CLASS);
		expect(editor.ui.view.editableView.element.querySelector(`.${INVISIBLE_CHARACTERS_LAYER_CLASS}`)).toBeNull();
		expect(command?.value).toBe(false);
		await editor.destroy();
	});

	it('registers a toolbar toggle component', async () => {
		const editor = await TestEditor.create({}, [Paragraph, InvisibleCharacters]);
		const item = editor.ui.componentFactory.create(INVISIBLE_CHARACTERS_COMMAND);
		expect(item).toBeTruthy();
		await editor.destroy();
	});
});
