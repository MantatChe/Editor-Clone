// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { FindAndReplace } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 28806 / tinymce#7277 exact probe', () => {
	it('includes the find-and-replace Close button in the panel tab order', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		const form = editor.ui.componentFactory.create('findAndReplace') as { element: HTMLElement | null; render(): void; open(): void; isOpen(): boolean };
		form.render();
		document.body.appendChild(form.element!);
		form.open();

		const closeButton = form.element!.querySelector<HTMLButtonElement>('button[aria-label="Close find and replace"]');
		expect(closeButton).not.toBeNull();
		expect(closeButton?.tabIndex).not.toBe(-1);
		closeButton!.click();
		expect(form.isOpen()).toBe(false);

		await editor.destroy();
	});
});
