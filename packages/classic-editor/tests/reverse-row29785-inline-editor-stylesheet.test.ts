// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor, InlineEditor, type ClassicEditorConfig } from '../src/index.js';

describe('reverse row 29785 / tinymce#9811 inline-editor stylesheet loading', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
		document.head
			.querySelectorAll('[data-editor-clone-theme-stylesheet]')
			.forEach(element => element.remove());
	});

	it('creates inline editing chrome without requesting default content or skin stylesheets', async () => {
		const source = document.createElement('div');
		source.innerHTML = '<p>Inline content</p>';
		document.body.append(source);
		const preexistingLinks = new Set(document.head.querySelectorAll('link[rel="stylesheet"]'));

		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			inline: true,
			content_css: '/missing/content.inline.min.css',
			skin_url: '/missing/skin.min.css',
		} as ClassicEditorConfig & { content_css: string; skin_url: string });

		const root = editor.ui.view.element!;
		const editable = editor.ui.view.editableView.element!;
		const addedLinks = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].filter(
			link => !preexistingLinks.has(link),
		);

		expect(root.classList.contains('ck-editor--inline')).toBe(true);
		expect(root.dataset.editorCloneEditorMode).toBe('inline');
		expect(editable.classList.contains('ck-editor__editable_inline')).toBe(true);
		expect(editable.getAttribute('contenteditable')).toBe('true');
		expect(addedLinks).toEqual([]);
		expect(editor.getData()).toBe('<p>Inline content</p>');
	});

	it('exposes an InlineEditor class that enables inline mode without extra configuration', async () => {
		const source = document.createElement('div');
		source.innerHTML = '<p>Inline class</p>';
		document.body.append(source);

		editor = await InlineEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		expect(editor).toBeInstanceOf(InlineEditor);
		expect(editor.ui.view.element?.dataset.editorCloneEditorMode).toBe('inline');
		expect(document.head.querySelector('[data-editor-clone-theme-stylesheet]')).toBeNull();
		expect(editor.getData()).toBe('<p>Inline class</p>');
	});
});
