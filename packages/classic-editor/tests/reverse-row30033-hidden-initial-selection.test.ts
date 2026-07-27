// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { FullPageHtml } from '../../full-page-html/src/index.js';
import { DEVELOPER_EDITOR_CONFIG } from '../src/developerconfig.js';
import { DEVELOPER_PLUGINS } from '../src/developerplugins.js';
import { ClassicEditor } from '../src/index.js';

describe('reverse worker row 30033 / tinymce#10847 hidden initial cursor', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('places initial selection in the first visible block after a hidden preserved HTML object', async () => {
		container = document.createElement('div');
		document.body.append(container);

		editor = await ClassicEditor.create(container, {
			...DEVELOPER_EDITOR_CONFIG,
			plugins: [...DEVELOPER_PLUGINS, FullPageHtml, GeneralHtmlSupport],
			toolbar: { items: [] },
			fullPageHtml: { enabled: true },
			generalHtmlSupport: {
				allow: [{ name: 'header', styles: true }],
			},
			initialData: '<header style="display:none">Hidden text</header><p>Visible text</p>',
		});

		const root = editor.model.getRoot('main')!;
		const position = editor.model.selection.getFirstPosition()!;
		const parent = position.parent;

		expect(parent).toBe(root.getChild(1));
		expect((parent as { name?: string }).name).toBe('paragraph');
		expect(position.offset).toBe(parent.maxOffset);
		expect(editor.getData()).toBe('<header style="display: none">Hidden text</header><p>Visible text</p>');
	});
});
