// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('row 29884 / tinymce#10105: accessible element path', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('labels the element-path landmark and gives every path item a descriptive name', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			initialData: '<p>Text</p>',
		});

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		await Promise.resolve();

		const path = editor.ui.view.element!.querySelector<HTMLElement>('.ck-element-path');
		const item = path?.querySelector<HTMLButtonElement>('.ck-element-path__item');

		expect(path?.getAttribute('role')).toBe('navigation');
		expect(path?.getAttribute('aria-label')).toBe('Element path');
		expect(item?.textContent).toBe('paragraph');
		expect(item?.getAttribute('aria-label')).toBe('Paragraph element');
		expect(item?.getAttribute('aria-current')).toBe('location');
	});
});
