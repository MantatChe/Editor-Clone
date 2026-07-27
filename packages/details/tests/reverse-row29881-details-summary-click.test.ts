// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../../classic-editor/src/index.js';
import { Details } from '../src/index.js';

describe('row 29881 / tinymce#10097: interactive details in visual editing', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('opens and closes details from its summary while keeping nested content editable', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Details],
			toolbar: { items: [] },
			initialData: '<details><summary>Menu</summary><p>Editable body</p></details>',
		});

		const detailsModel = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const detailsDom = editor.ui.view.editableView.element!.querySelector<HTMLDetailsElement>('details')!;
		const summaryDom = detailsDom.querySelector<HTMLElement>('summary')!;
		const contentDom = detailsDom.querySelector<HTMLElement>('.editor-details__content')!;

		expect(detailsModel.getAttribute('detailsCollapsed')).toBe(true);
		expect(detailsDom.hasAttribute('open')).toBe(false);
		expect(contentDom.getAttribute('contenteditable')).toBe('true');

		summaryDom.click();
		await Promise.resolve();

		expect(detailsModel.getAttribute('detailsCollapsed')).toBe(false);
		expect(detailsDom.hasAttribute('open')).toBe(true);

		summaryDom.click();
		await Promise.resolve();

		expect(detailsModel.getAttribute('detailsCollapsed')).toBe(true);
		expect(detailsDom.hasAttribute('open')).toBe(false);
	});
});
