// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Image } from '@editor-clone/image';
import { Link } from '@editor-clone/link';
import { List } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { ClassicEditor } from '../src/index.js';

describe('reverse row 29798 / tinymce#9830 context-menu string configuration', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
	});

	it('expands table, link, lists, and image groups from the legacy contextmenu string', async () => {
		const source = document.createElement('div');
		source.innerHTML = '<p>Right click me</p>';
		document.body.append(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Table, Link, List, Image],
			toolbar: { items: [] },
			contextmenu: 'table link lists image',
		});

		const event = new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: 40,
			clientY: 60,
		});
		editor.ui.view.editableView.element!.dispatchEvent(event);

		const menu = document.querySelector<HTMLElement>('.ck-context-menu');
		const labels = [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].map(item =>
			item.getAttribute('aria-label'),
		);
		expect(event.defaultPrevented).toBe(true);
		expect(menu?.hidden).toBe(false);
		expect(labels).toEqual(
			expect.arrayContaining(['Insert table', 'Link', 'Bulleted list', 'Numbered list', 'Insert image']),
		);
	});
});
