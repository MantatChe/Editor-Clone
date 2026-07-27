// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor, type ClassicEditorConfig } from '../src/index.js';

describe('row 29733 / tinymce#9688: content_css test-runtime compatibility', () => {
	const editors: ClassicEditor[] = [];

	afterEach(async () => {
		await Promise.all(editors.splice(0).map(editor => editor.destroy()));
		document.body.innerHTML = '';
		document.head.querySelectorAll('[data-editor-clone-theme-stylesheet]').forEach(element => element.remove());
	});

	it.each([false, 'default'] as const)(
		'runs in the DOM test environment without a stylesheet request for content_css=%s',
		async contentCss => {
			const source = document.createElement('div');
			source.innerHTML = '<p>Test content</p>';
			document.body.append(source);
			const preexistingLinks = new Set(document.head.querySelectorAll('link[rel="stylesheet"]'));

			const editor = await ClassicEditor.create(source, {
				plugins: [Paragraph],
				toolbar: { items: [] },
				content_css: contentCss,
			} as ClassicEditorConfig & { content_css: false | 'default' });
			editors.push(editor);

			const addedLinks = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].filter(
				link => !preexistingLinks.has(link),
			);
			expect(addedLinks).toEqual([]);
			expect(editor.getData()).toBe('<p>Test content</p>');
		},
	);
});
