// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { ImageLink, IMAGE_BLOCK, IMAGE_INLINE } from '@editor-clone/image';
import { HardBreak } from '../../hard-break/src/index.js';
import { List } from '../../list/src/index.js';
import { ListProperties } from '../../list-properties/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { getCaption } from '../src/imagecaptionutils.js';
import { ImageCaption } from '../src/index.js';
import { Table } from '../../table/src/index.js';
import { flushCommandRefresh, MountedTestEditor, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('ImageCaption', () => {
	it('round-trips block image caption through data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image"><img src="${PNG}" alt=""><figcaption>Quarterly plan</figcaption></figure>`,
		);

		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt=""><figcaption>Quarterly plan</figcaption></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(getCaption(image)?.getChild(0)).toMatchObject({ data: 'Quarterly plan' });
		await editor.destroy();
	});

	it('toggleImageCaption adds and removes caption on a selected block image', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('toggleImageCaption', { text: 'Caption' });
		expect(getCaption(image)?.getChild(0)).toMatchObject({ data: 'Caption' });
		expect(editor.getData()).toContain('<figcaption>Caption</figcaption>');

		editor.execute('toggleImageCaption');
		expect(getCaption(image)).toBeNull();
		expect(editor.getData()).not.toContain('figcaption');
		await editor.destroy();
	});

	it('row 14610 / reference-editor#16640: toggling a caption preserves the selected image element and source', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" width="644" alt="Screenshot"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('toggleImageCaption', { text: 'Screenshot caption' });

		expect(image.parent).toBe(editor.model.getRoot('main'));
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt="Screenshot" width="644"><figcaption>Screenshot caption</figcaption></figure>`,
		);

		editor.execute('toggleImageCaption');

		expect(image.parent).toBe(editor.model.getRoot('main'));
		expect(getCaption(image)).toBeNull();
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="Screenshot" width="644"></figure>`);
		await editor.destroy();
	});

	it('row 12101 / reference-editor#12650: caption toolbar button is registered when image caption is loaded', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('toggleImageCaption')).toBe(true);

		const button = editor.ui.componentFactory.create('toggleImageCaption');
		button.render();
		expect(button.element?.matches('button.ck-image-caption-button[aria-label="Image caption"]')).toBe(true);
		expect(button.element?.getAttribute('aria-pressed')).toBe('false');
		expect(button.element?.querySelector('svg')).not.toBeNull();
		button.destroy();
		await editor.destroy();
	});

	it('row 9933 / reference-editor#9592: deleting all caption content is persisted and does not restore stale text', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>foo</figcaption></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = getCaption(image)!;

		editor.model.change(writer => writer.remove(writer.createRangeIn(caption)));
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt=""><figcaption></figcaption></figure>`);

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		editor.execute('toggleImageCaption');
		editor.execute('toggleImageCaption');

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt=""><figcaption></figcaption></figure>`);
		await editor.destroy();
	});


	it('row 12206 / reference-editor#12797: source-edited <br> in image captions round-trips without crashing', async () => {
		const editor = await TestEditor.create({}, [ImageCaption, HardBreak]);

		expect(() =>
			editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>Line one<br>Line two</figcaption></figure>`),
		).not.toThrow();
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt=""><figcaption>Line one<br>Line two</figcaption></figure>`,
		);

		await editor.destroy();
	});

	it('row 12263 / reference-editor#12880: repeated IME spaces keep the caret inside image caption', async () => {
		const editor = await TestEditor.create({}, [ImageCaption, Typing]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>説明</figcaption></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = getCaption(image)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(caption, 'end')));

		for (let i = 0; i < 3; i++) {
			editor.editing.view.fire(
				'beforeinput',
				new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', cancelable: true }),
			);
		}

		expect(editor.model.selection.getFirstPosition()?.parent).toBe(caption);
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt=""><figcaption>説明   </figcaption></figure>`,
		);
		await editor.destroy();
	});

	it('row 12265 / reference-editor#12883: repeated spaces at the end of an image caption keep the caret there', async () => {
		const editor = await TestEditor.create({}, [ImageCaption, Typing]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>Safari caption</figcaption></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = getCaption(image)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(caption, 'end')));

		for (let i = 0; i < 12; i++) {
			editor.editing.view.fire(
				'beforeinput',
				new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', cancelable: true }),
			);
		}

		expect(editor.model.selection.getFirstPosition()?.parent).toBe(caption);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('Safari caption'.length + 12);
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt=""><figcaption>Safari caption            </figcaption></figure>`,
		);
		await editor.destroy();
	});

	it('disables toggleImageCaption for inline images', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>A<img src="${PNG}" alt="inline">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		await flushCommandRefresh();

		expect(editor.commands.get('toggleImageCaption')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('downcasts caption as nested editable in editing view', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>Live</figcaption></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const figure = editor.editing.mapper.toViewElement(image);
		expect(figure).toBeTruthy();
		const figcaption = [...figure!.getChildren()].find(
			child => child instanceof view.ViewElement && child.name === 'figcaption',
		) as view.EditableElement | undefined;
		expect(figcaption?.getAttribute('contenteditable')).toBe('true');
		expect(figcaption?.getAttribute('role')).toBe('textbox');
		expect(figcaption?.getAttribute('aria-label')).toBe('Image caption');
		expect(figcaption?.getAttribute('style')).toContain('line-height:1.4');
		await editor.destroy();
	});

	it('row 6005 displays the caption editable for an image nested inside a table cell', async () => {
		const editor = await TestEditor.create({}, [Table, ImageCaption]);
		editor.setData(
			`<table><tr><td><figure class="image"><img src="${PNG}" alt=""><figcaption>Inside table</figcaption></figure></td></tr></table>`,
		);
		editor.editing.forceRender();
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const image = [...cell.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_BLOCK,
		) as model.Element;
		const figure = editor.editing.mapper.toViewElement(image);
		const figcaption = [...(figure?.getChildren() ?? [])].find(
			child => child instanceof view.ViewElement && child.name === 'figcaption',
		) as view.ViewElement | undefined;

		expect(figcaption?.getAttribute('contenteditable')).toBe('true');
		expect(figcaption?.getAttribute('role')).toBe('textbox');
		expect(figcaption?.getChild(0)).toMatchObject({ data: 'Inside table' });
		await editor.destroy();
	});

	it('row 11182 / reference-editor#11374: an image with caption stays inside the existing list item', async () => {
		const editor = await TestEditor.create({}, [List, ImageCaption]);

		editor.setData(
			`<ol><li><p>Before</p><figure class="image"><img src="${PNG}" alt=""><figcaption>Caption</figcaption></figure><p>After</p></li><li>Next</li></ol>`,
		);

		const root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(1);
		expect((root.getChild(0) as model.Element).name).toBe('list');
		expect(editor.getData()).toBe(
			`<ol><li><p>Before</p><figure class="image"><img src="${PNG}" alt=""><figcaption>Caption</figcaption></figure><p>After</p></li><li>Next</li></ol>`,
		);
		await editor.destroy();
	});

	it('row 13015 / reference-editor#14108: list followed by resized captioned image remains editable', async () => {
		const editor = await TestEditor.create({}, [List, ImageCaption, Typing]);
		editor.setData(
			'<ol><li>Why the content cannot be edited?</li></ol>' +
				'<figure class="image image_resized"><img src="/img/643a00e74c177.png"><figcaption>Picture</figcaption></figure>',
		);
		const root = editor.model.getRoot('main')!;
		const list = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			const firstItem = list.getChild(0) as model.Element;
			writer.setSelection(writer.createPositionAt(firstItem, 'end'));
		});

		const event = new InputEvent('beforeinput', { inputType: 'insertText', data: '!', cancelable: true });
		editor.editing.view.fire('beforeinput', event);

		expect(editor.getData()).toBe(
			'<ol><li>Why the content cannot be edited?!</li></ol>' +
				'<figure class="image"><img src="/img/643a00e74c177.png" alt=""><figcaption>Picture</figcaption></figure>',
		);
		await editor.destroy();
	});

	it('row 10072 / reference-editor#9794: linked inline images in captions are replaced with safe alt text instead of crashing', async () => {
		const editor = await TestEditor.create({}, [Table, ImageCaption, ImageLink]);

		expect(() =>
			editor.setData(
				`<table><caption><a href="https://example.test"><img src="${PNG}" alt="caption pixel"></a></caption><tr><td><p>A</p></td></tr></table>` +
					`<figure class="image"><img src="${PNG}" alt=""><figcaption><a href="https://example.test"><img src="${PNG}" alt="image pixel"></a></figcaption></figure>`,
			),
		).not.toThrow();

		const data = editor.getData();
		expect(data).not.toContain('<caption><a');
		expect(data).not.toContain('<figcaption><a');
		expect(data).not.toContain('<img src="' + PNG + '" alt="caption pixel"');
		expect(data).toContain('<caption>caption pixel</caption>');
		expect(data).toContain('<figcaption>image pixel</figcaption>');
		await editor.destroy();
	});

	it('row 12866 / reference-editor#13858: list markup inside an image caption with list properties does not crash', async () => {
		const editor = await TestEditor.create({}, [ImageCaption, ListProperties]);

		expect(() =>
			editor.setData(
				`<figure class="image"><img src="${PNG}" width="1208"><figcaption><ul><li>foo</li></ul></figcaption></figure>`,
			),
		).not.toThrow();
		expect(editor.getData()).toContain('<figcaption>');
		expect(editor.getData()).toContain('foo');

		await editor.destroy();
	});

	it('imageAltText and toggleImageCaption compose without overwriting each other', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('imageAltText', { alt: 'Mountain peak' });
		editor.execute('toggleImageCaption', { text: 'Quarterly plan' });
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt="Mountain peak"><figcaption>Quarterly plan</figcaption></figure>`,
		);

		editor.execute('imageAltText', { alt: '' });
		expect(getCaption(image)?.getChild(0)).toMatchObject({ data: 'Quarterly plan' });
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt=""><figcaption>Quarterly plan</figcaption></figure>`,
		);

		editor.execute('toggleImageCaption');
		editor.execute('imageAltText', { alt: 'Final alt' });
		expect(getCaption(image)).toBeNull();
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="Final alt"></figure>`);
		await editor.destroy();
	});

	it('returns focus to the editing surface after the toolbar caption button adds a caption (#12165)', async () => {
		const editor = await MountedTestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure><p>After</p>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const button = editor.ui.componentFactory.create('toggleImageCaption');
		button.render();
		document.body.append(button.element!);
		const originalPrompt = globalThis.prompt;
		globalThis.prompt = () => 'Caption';
		try {
			button.element!.focus();
			button.element!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
			await flushCommandRefresh();

			expect(getCaption(image)?.getChild(0)).toMatchObject({ data: 'Caption' });
			const caption = editor.editableElement.querySelector('figcaption');
			expect(caption).toBeTruthy();
			expect(document.activeElement).toBe(caption);
		} finally {
			if (originalPrompt) globalThis.prompt = originalPrompt;
			else delete (globalThis as { prompt?: unknown }).prompt;
			button.element?.remove();
			await editor.destroy();
		}
	});

	it('row 11889 / reference-editor#12364: toolbar caption toggle moves focus into the new caption', async () => {
		const editor = await MountedTestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure><p>After</p>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const button = editor.ui.componentFactory.create('toggleImageCaption');
		button.render();
		document.body.append(button.element!);
		const originalPrompt = globalThis.prompt;
		globalThis.prompt = () => '';
		try {
			button.element!.focus();
			button.element!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
			await flushCommandRefresh();

			const caption = editor.editableElement.querySelector('figcaption');
			expect(caption).toBeTruthy();
			expect(document.activeElement).toBe(caption);
		} finally {
			if (originalPrompt) globalThis.prompt = originalPrompt;
			else delete (globalThis as { prompt?: unknown }).prompt;
			button.element?.remove();
			await editor.destroy();
		}
	});
});
