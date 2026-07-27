// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import {
	IMAGE_ALT,
	IMAGE_INLINE,
	IMAGE_MISSING_ALT_ATTR,
	ImageAltDialogView,
	isImageWidgetWithMissingAlt,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

async function flushCommandRefresh(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(resolve));
}

describe('ImageAlt', () => {
	it('imageAltText sets and clears alt on a selected block image', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('imageAltText', { alt: 'Mountain peak' });
		expect(image.getAttribute(IMAGE_ALT)).toBe('Mountain peak');
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="Mountain peak"></figure>`);

		editor.execute('imageAltText', { alt: '' });
		expect(image.hasAttribute(IMAGE_ALT)).toBe(false);
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		await editor.destroy();
	});

	it('imageAltText updates alt on a selected inline image', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>A<img src="${PNG}" alt="">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		await flushCommandRefresh();

		editor.execute('imageAltText', { alt: 'Inline icon' });
		expect(inline.getAttribute(IMAGE_ALT)).toBe('Inline icon');
		expect(editor.getData()).toBe(`<p>A<img src="${PNG}" alt="Inline icon">B</p>`);
		await editor.destroy();
	});

	it('disables imageAltText when no image is selected', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		await flushCommandRefresh();
		expect(editor.commands.get('imageAltText')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('registers the image alt text toolbar dialog control', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('imageAltText')).toBe(true);
		const control = editor.ui.componentFactory.create('imageAltText');
		control.render();
		expect(control.element?.querySelector('button[aria-label="Image text alternative: empty"]')).not.toBeNull();
		await editor.destroy();
	});

	it('row 13707 / reference-editor#15165: keyboard users can open the alt-text dialog and apply text', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		const control = editor.ui.componentFactory.create('imageAltText');
		control.render();
		document.body.appendChild(control.element!);

		const button = control.element!.querySelector<HTMLButtonElement>('button')!;
		button.focus();
		button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
		const input = control.element!.querySelector<HTMLInputElement>('input[aria-label^="Image text alternative"]')!;
		input.value = 'Keyboard alt';
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

		expect(image.getAttribute(IMAGE_ALT)).toBe('Keyboard alt');
		control.destroy();
		await editor.destroy();
	});

	it('row 11818 / reference-editor#12268: image alt control conveys whether text alternative is present', async () => {
		const editor = await TestEditor.create({ image: { alt: { warnOnMissing: true } } });
		editor.setData(`<figure class="image"><img src="${PNG}" alt="Diagram"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const control = editor.ui.componentFactory.create('imageAltText');
		control.render();
		const button = control.element?.querySelector('button') as HTMLButtonElement;

		expect(button.textContent).toContain('Image text alternative');
		expect(button.getAttribute('aria-label')).toBe('Image text alternative: present');
		expect(button.dataset.altState).toBe('present');
		expect(button.title).toBe('Image text alternative present');

		editor.execute('imageAltText', { alt: '' });
		await flushCommandRefresh();

		expect(button.getAttribute('aria-label')).toBe('Image text alternative: missing');
		expect(button.dataset.altState).toBe('missing');
		expect(button.title).toBe('Image text alternative is missing');
		await editor.destroy();
	});

	it('closes an open image alt dialog on outside mousedown when focus returns to the editor', () => {
		const dialog = new ImageAltDialogView(undefined);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		dialog.open();
		expect(dialog.isOpen()).toBe(true);

		document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

		expect(dialog.isOpen()).toBe(false);
		dialog.destroy();
	});

	it('marks selected images with missing alt when warnOnMissing is enabled', async () => {
		const editor = await TestEditor.create({ image: { alt: { warnOnMissing: true } } });
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const widget = editor.editing.mapper.toViewElement(image);
		expect(widget).toBeInstanceOf(view.ViewElement);
		expect((widget as view.ViewElement).getAttribute(IMAGE_MISSING_ALT_ATTR)).toBe('true');
		expect(isImageWidgetWithMissingAlt(widget as view.ViewElement)).toBe(true);

		editor.execute('imageAltText', { alt: 'Described' });
		await flushCommandRefresh();
		editor.editing.forceRender();
		const updated = editor.editing.mapper.toViewElement(image);
		expect((updated as view.ViewElement).getAttribute(IMAGE_MISSING_ALT_ATTR)).toBeUndefined();
		await editor.destroy();
	});

	it('does not mark missing alt when warnOnMissing is disabled', async () => {
		const editor = await TestEditor.create({ image: { alt: { warnOnMissing: false } } });
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const widget = editor.editing.mapper.toViewElement(image);
		expect((widget as view.ViewElement).getAttribute(IMAGE_MISSING_ALT_ATTR)).toBeUndefined();
		await editor.destroy();
	});

	it('never leaks missing-alt editing markers into saved data output', async () => {
		const editor = await TestEditor.create({ image: { alt: { warnOnMissing: true } } });
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		expect(editor.getData()).not.toContain(IMAGE_MISSING_ALT_ATTR);
		await editor.destroy();
	});
});
