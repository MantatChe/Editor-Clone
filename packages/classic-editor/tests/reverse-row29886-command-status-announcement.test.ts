// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Bold } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse exact row 29886 / tinymce#10107', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('announces toolbar and shortcut command outcomes as WCAG status messages', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Bold],
			toolbar: { items: ['bold'] },
			initialData: '<p>Text</p>',
		});
		const status = editor.ui.view.element!.querySelector<HTMLElement>(
			'[data-editor-clone-command-status="polite"]',
		);
		const button = editor.ui.view.toolbar!.element!.querySelector<HTMLButtonElement>('button')!;

		expect(status).not.toBeNull();
		button.click();
		await Promise.resolve();
		await Promise.resolve();
		expect(status!.textContent).toBe('Bold applied');

		editor.execute('bold');
		await Promise.resolve();
		await Promise.resolve();
		expect(status!.textContent).toBe('Bold removed');
	});
});
