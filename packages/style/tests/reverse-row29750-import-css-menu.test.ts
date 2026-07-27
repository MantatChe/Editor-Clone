// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 29750 / tinymce#9732 imported CSS format menu', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('appends imported CSS formats by default and keeps the style dropdown expandable', async () => {
		const editor = await TestEditor.create({
			style: {
				definitions: [{ name: 'lead', element: 'p', classes: 'lead', label: 'Lead' }],
				importCss: {
					cssText: `
						.warning { color: #a00; }
						h2.product-title { letter-spacing: .02em; }
						#unsafe.bad, p[data-state].bad, p > .nested { color: red; }
					`,
				},
			},
		});
		try {
			editor.setData('<p>Attention</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

			const dropdown = editor.ui.componentFactory.create('style');
			dropdown.render();
			const select = dropdown.element!.querySelector('select')!;
			const optionValues = [...select.options].map(option => option.value);
			expect(optionValues).toEqual(['default', 'lead', 'warning', 'product-title']);

			select.value = 'warning';
			select.dispatchEvent(new Event('change'));
			expect(editor.getData()).toBe('<p class="warning">Attention</p>');
			dropdown.destroy();
		} finally {
			await editor.destroy();
		}
	});

	it('loads external content_css before UI init and honors explicit replace semantics', async () => {
		const fetchMock = vi.fn(async () => new Response('p.remote-note { font-style: italic; }', { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		const editor = await TestEditor.create({
			content_css: ['https://cdn.example.test/editor.css'],
			importcss_append: false,
			style: {
				definitions: [{ name: 'local', element: 'p', classes: 'local' }],
			},
		});
		try {
			const dropdown = editor.ui.componentFactory.create('style');
			dropdown.render();
			const values = [...dropdown.element!.querySelectorAll<HTMLOptionElement>('option')].map(
				option => option.value,
			);
			expect(values).toEqual(['default', 'remote-note']);
			expect(fetchMock).toHaveBeenCalledOnce();
			expect(fetchMock.mock.calls[0]?.[0]).toBe('https://cdn.example.test/editor.css');
			dropdown.destroy();
		} finally {
			await editor.destroy();
		}
	});
});
