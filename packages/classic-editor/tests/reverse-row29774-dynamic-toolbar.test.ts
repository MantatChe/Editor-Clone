// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold, Italic } from '@editor-clone/basic-styles';
import { ClassicEditor } from '../src/index.js';

describe('row 29774 / tinymce#9791 dynamic toolbar configuration', () => {
	let editor: ClassicEditor | null = null;
	let source: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		source?.remove();
		source = null;
	});

	it('resolves initial toolbar items from an editor/source callback', async () => {
		source = document.createElement('div');
		source.id = 'compact-editor';
		source.innerHTML = '<p>Keep this document.</p>';
		document.body.appendChild(source);

		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Bold, Italic],
			toolbar: ({ sourceElement }) => ({
				items: sourceElement?.id === 'compact-editor' ? ['bold'] : ['italic'],
			}),
		});

		const toolbar = editor.ui.view.toolbar!.element!;
		expect(toolbar.querySelector('[aria-label*="Bold"]')).toBeTruthy();
		expect(toolbar.querySelector('[aria-label*="Italic"]')).toBeNull();
		expect(editor.getData()).toBe('<p>Keep this document.</p>');
	});

	it('updates toolbar items from a callback without recreating the editor or document', async () => {
		source = document.createElement('div');
		source.innerHTML = '<p>Persistent data.</p>';
		document.body.appendChild(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Bold, Italic],
			toolbar: { items: ['bold'] },
		});
		const sameEditor = editor;
		const toolbar = editor.ui.view.toolbar!.element!;
		const editable = editor.ui.view.editableView.element!;
		toolbar.querySelector<HTMLButtonElement>('[aria-label*="Bold"]')?.focus();

		const nextItems = editor.ui.updateToolbar(current => {
			expect(current).toEqual(['bold']);
			return ['italic', '|', 'bold'];
		});

		expect(nextItems).toEqual(['italic', '|', 'bold']);
		expect(editor).toBe(sameEditor);
		expect(editor.getData()).toBe('<p>Persistent data.</p>');
		expect(editor.ui.view.editableView.element).toBe(editable);
		expect(toolbar.querySelector('[aria-label*="Italic"]')).toBeTruthy();
		expect(toolbar.querySelector('[aria-label*="Bold"]')).toBeTruthy();
		expect(toolbar.contains(document.activeElement)).toBe(true);
	});
});
