// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { IMAGE_ALT, IMAGE_BLOCK } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';
const HTTPS = 'https://example.com/pixel.png';

describe('ImageInsertUrl', () => {
	it('registers an insert-image toolbar dropdown with URL input', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('insertImage')).toBe(true);
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		expect(control.element?.querySelector('button[aria-label="Insert image via URL"]')).not.toBeNull();
		expect(control.element?.querySelector('input[aria-label="Image URL"]')).not.toBeNull();
		await editor.destroy();
	});

	it('row 13950 / reference-editor#15551: URL dialog inputs leave focus-outline space away from labels', async () => {
		const editor = await TestEditor.create();
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		const panel = control.element!.querySelector<HTMLElement>('.ck-image-insert-url-dialog__panel')!;
		const urlInput = control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]')!;
		const altInput = control.element!.querySelector<HTMLInputElement>('input[aria-label="Image alt text"]')!;

		expect(panel.style.gap).toBe('0.5rem 0.6rem');
		for (const input of [urlInput, altInput]) {
			expect(input.style.minHeight).toBe('2rem');
			expect(input.style.marginTop).toBe('2px');
			expect(input.style.marginBottom).toBe('2px');
			expect(input.style.paddingLeft).toBe('0.45rem');
		}
		control.destroy();
		await editor.destroy();
	});

	it('row 13649 / reference-editor#15078: the default Insert image control opens the URL dialog instead of a file picker', async () => {
		const editor = await TestEditor.create();
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		control.set('isEnabled', true);

		expect(control.element!.querySelector('input[type="file"]')).toBeNull();
		control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!.click();

		expect(control.element!.querySelector<HTMLElement>('.ck-image-insert-url-dialog__panel')!.hidden).toBe(false);
		expect(document.activeElement).toBe(control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]'));
		control.destroy();
		await editor.destroy();
	});

	it('inserts a block image when the dialog submits a normalized URL', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		editor.execute('insertImage', { src: HTTPS, alt: 'Remote pixel' });
		expect(editor.getData()).toBe(
			`<p>Before</p><figure class="image"><img src="${HTTPS}" alt="Remote pixel"></figure><p></p>`,
		);
		await editor.destroy();
	});

	it('row 15779 / reference-editor#18921: rejects empty and whitespace-only image URLs', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		control.set('isEnabled', true);
		control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!.click();

		const input = control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]')!;
		const submit = control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image from URL"]')!;
		for (const value of ['', '   ']) {
			input.value = value;
			input.dispatchEvent(new Event('input', { bubbles: true }));
			submit.click();
			expect(editor.getData()).toBe('<p></p>');
			expect(control.element!.querySelector<HTMLElement>('[role="alert"]')?.style.display).toBe('block');
		}

		control.destroy();
		await editor.destroy();
	});

	it('rejects unsafe image URLs before they enter the model', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		editor.execute('insertImage', { src: 'javascript:alert(1)' });
		expect(editor.getData()).toBe('<p>Before</p>');
		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		await editor.destroy();
	});

	it('dialog execute path inserts data URLs with optional alt text', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 0)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(IMAGE_ALT)).toBe('pixel');
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure><p></p>`);
		await editor.destroy();
	});

	it('row 11002 / reference-editor#11134: insert-by-URL dialog can transform submitted image URLs', async () => {
		const editor = await TestEditor.create({
			image: {
				insertViaUrl: {
					transformUrl: (url: string) => `${url.replace(/\/$/, '')}/some/additional/path.png`,
				},
			},
		});
		editor.setData('<p></p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 0)));
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		control.set('isEnabled', true);
		control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!.click();
		const input = control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]')!;
		input.value = 'https://example.com';
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="https://example.com/some/additional/path.png" alt=""></figure><p></p>',
		);
		control.destroy();
		await editor.destroy();
	});

	it('row 11780 / reference-editor#12215: ArrowDown opens the insert-by-URL panel for keyboard users', async () => {
		const editor = await TestEditor.create();
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		control.set('isEnabled', true);
		const button = control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!;

		button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));

		expect(control.element!.querySelector<HTMLElement>('.ck-image-insert-url-dialog__panel')!.hidden).toBe(false);
		expect(document.activeElement).toBe(control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]'));
		control.destroy();
		await editor.destroy();
	});

	it('row 13707 / reference-editor#15165: keyboard users can open image insertion and reach URL/alt controls', async () => {
		const editor = await TestEditor.create();
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		control.set('isEnabled', true);
		const button = control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!;

		button.focus();
		button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

		const panel = control.element!.querySelector<HTMLElement>('.ck-image-insert-url-dialog__panel')!;
		expect(panel.hidden).toBe(false);
		expect(document.activeElement).toBe(control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]'));
		expect(control.element!.querySelector<HTMLInputElement>('input[aria-label="Image alt text"]')?.disabled).toBe(false);
		expect(control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image from URL"]')?.disabled).toBe(false);
		control.destroy();
		await editor.destroy();
	});

	it('row 11792 / reference-editor#12229: submitting image URL returns focus from the toolbar to the editable', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		control.set('isEnabled', true);
		control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!.click();
		const input = control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]')!;
		input.value = HTTPS;
		input.focus();

		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe(`<figure class="image"><img src="${HTTPS}" alt=""></figure><p></p>`);
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		control.destroy();
		await editor.destroy();
	});

	it('row 14768 / reference-editor#16902: the image URL field submits on Enter like other URL fields', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		control.set('isEnabled', true);
		control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!.click();
		const input = control.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]')!;
		input.value = HTTPS;
		input.focus();

		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe(`<figure class="image"><img src="${HTTPS}" alt=""></figure><p></p>`);
		expect(control.element!.querySelector<HTMLElement>('.ck-image-insert-url-dialog__panel')!.hidden).toBe(true);
		control.destroy();
		await editor.destroy();
	});
});
