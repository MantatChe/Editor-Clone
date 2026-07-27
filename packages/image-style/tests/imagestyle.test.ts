// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { IMAGE_BLOCK, IMAGE_INLINE, Image } from '@editor-clone/image';
import { IMAGE_WIDTH, ImageResize } from '@editor-clone/image-resize';
import { IMAGE_CAPTION, ImageCaption } from '@editor-clone/image-caption';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo } from '@editor-clone/undo';
import { IMAGE_STYLE } from '../src/constants.js';
import { ImageStyle } from '../src/index.js';
import { flushCommandRefresh, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('ImageStyle', () => {
	it('row 14403 / reference-editor#16283: image style loads without schema errors regardless of plugin order', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ImageStyle, Image]);

		expect(editor.model.schema.isRegistered(IMAGE_BLOCK)).toBe(true);
		expect(editor.model.schema.isRegistered(IMAGE_INLINE)).toBe(true);
		expect(editor.model.schema.checkAttribute(IMAGE_BLOCK, IMAGE_STYLE)).toBe(true);
		await editor.destroy();
	});

	it('round-trips block image side style through data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image image-style-side"><img src="${PNG}" alt=""></figure>`);

		expect(editor.getData()).toBe(`<figure class="image image-style-side"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(IMAGE_STYLE)).toBe('side');
		await editor.destroy();
	});

	it('row 10775 / reference-editor#10823: initial data with custom imageStyle:block does not break setData', async () => {
		const editor = await TestEditor.create({
			image: {
				styles: [{ name: 'block', title: 'Block image', className: 'image-style-block' }],
			},
		});

		editor.setData(`<figure class="image image-style-block"><img src="${PNG}" alt=""></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(IMAGE_STYLE)).toBe('block');
		expect(editor.getData()).toBe(`<figure class="image image-style-block"><img src="${PNG}" alt=""></figure>`);
		await editor.destroy();
	});

	it('imageStyle command applies and toggles off a preset on a selected block image', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('imageStyle', { value: 'side' });
		expect(image.getAttribute(IMAGE_STYLE)).toBe('side');
		expect(editor.getData()).toContain('image-style-side');

		editor.execute('imageStyle', { value: 'side' });
		expect(image.getAttribute(IMAGE_STYLE)).toBeUndefined();
		expect(editor.getData()).not.toContain('image-style-side');
		await editor.destroy();
	});

	it('row 13670 / reference-editor#15102: applying a custom image style without className does not throw', async () => {
		const editor = await TestEditor.create({
			image: {
				styles: [{ name: 'noClassName', title: 'No class name' }],
			},
		});
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(() => editor.execute('imageStyle', { value: 'noClassName' })).not.toThrow();
		expect(image.getAttribute(IMAGE_STYLE)).toBe('noClassName');
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		await editor.destroy();
	});

	it('row 11894 / reference-editor#12371: custom image styles compose with alignment styles', async () => {
		const editor = await TestEditor.create({
			image: {
				styles: [
					{ name: 'alignLeft', title: 'Align left', className: 'image-style-align-left' },
					{ name: 'alignRight', title: 'Align right', className: 'image-style-align-right' },
					{ name: 'bordered', title: 'Bordered', className: 'image-style-bordered' },
					{ name: 'halfSize', title: 'Half size', className: 'image-style-half-size' },
					{ name: 'fullSize', title: 'Full size', className: 'image-style-full-size' },
				],
			},
		});
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('imageStyle', { value: 'alignLeft' });
		editor.execute('imageStyle', { value: 'bordered' });
		expect(String(image.getAttribute(IMAGE_STYLE))).toContain('alignLeft');
		expect(String(image.getAttribute(IMAGE_STYLE))).toContain('bordered');
		expect(editor.getData()).toContain('image-style-align-left');
		expect(editor.getData()).toContain('image-style-bordered');

		editor.execute('imageStyle', { value: 'alignRight' });
		expect(String(image.getAttribute(IMAGE_STYLE))).not.toContain('alignLeft');
		expect(String(image.getAttribute(IMAGE_STYLE))).toContain('alignRight');
		expect(String(image.getAttribute(IMAGE_STYLE))).toContain('bordered');

		editor.execute('imageStyle', { value: 'halfSize' });
		editor.execute('imageStyle', { value: 'fullSize' });
		expect(String(image.getAttribute(IMAGE_STYLE))).not.toContain('halfSize');
		expect(String(image.getAttribute(IMAGE_STYLE))).toContain('fullSize');
		expect(String(image.getAttribute(IMAGE_STYLE))).toContain('bordered');
		await editor.destroy();
	});

	it('disables imageStyle for inline images', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>A<img src="${PNG}" alt="inline">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		await flushCommandRefresh();

		expect(editor.commands.get('imageStyle')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('row 14017 / reference-editor#15652: inline-only image styles can be reached and edited before the image', async () => {
		const editor = await TestEditor.create({
			image: {
				styles: [
					{
						name: 'float-left',
						title: 'Left-aligned',
						className: 'image-style-align-left',
						modelElements: [IMAGE_INLINE],
					},
					{
						name: 'inline',
						title: 'Default',
						className: 'image-style-inline',
						modelElements: [IMAGE_INLINE],
					},
				],
			},
		});
		editor.setData(`<p><img class="image-style-align-left" src="${PNG}" alt="Chris"></p><p>The singing Canadian</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = paragraph.getChild(0) as model.Element;
		expect(inline.name).toBe(IMAGE_INLINE);
		expect(inline.getAttribute(IMAGE_STYLE)).toBe('float-left');

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(inline));
		});
		await flushCommandRefresh();
		expect(editor.commands.get('imageStyle')?.isEnabled).toBe(true);
		editor.execute('imageStyle', { value: 'inline' });
		expect(inline.getAttribute(IMAGE_STYLE)).toBe('inline');

		editor.model.change(writer => {
			writer.insertText('Before ', paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 7));
		});

		expect(editor.getData()).toBe(
			`<p>Before <img src="${PNG}" alt="Chris" class="image-style-inline"></p><p>The singing Canadian</p>`,
		);
		await editor.destroy();
	});

	it('preserves width and imageStyle independently on block images', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageStyle, ImageResize, Undo]);
		editor.setData(`<figure class="image image-style-side"><img src="${PNG}" style="width:120px" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('120px');
		expect(image.getAttribute(IMAGE_STYLE)).toBe('side');

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		editor.execute('imageStyle', { value: 'alignCenter' });
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('120px');
		expect(image.getAttribute(IMAGE_STYLE)).toBe('alignCenter');
		expect(editor.getData()).toContain('width:120px');
		expect(editor.getData()).toContain('image-style-align-center');
		await editor.destroy();
	});

	it('row 14034 / reference-editor#15681: replacing an image source preserves its image style', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageStyle, Undo]);
		editor.setData(`<figure class="image image-style-side"><img src="${PNG}" alt="side"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('replaceImageSource', { src: '/images/replaced.png', alt: 'replaced' });

		expect(image.getAttribute(IMAGE_STYLE)).toBe('side');
		expect(editor.getData()).toBe(
			'<figure class="image image-style-side"><img src="/images/replaced.png" alt="replaced"></figure>',
		);
		await editor.destroy();
	});

	it('imageStyle and toggleImageCaption compose without overwriting each other', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageStyle, ImageCaption, Undo]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('imageStyle', { value: 'side' });
		editor.execute('toggleImageCaption', { text: 'Quarterly plan' });
		expect(image.getAttribute(IMAGE_STYLE)).toBe('side');
		expect(
			[...image.getChildren()].some(child => child instanceof model.Element && child.name === IMAGE_CAPTION),
		).toBe(true);
		expect(editor.getData()).toContain('image-style-side');
		expect(editor.getData()).toContain('<figcaption>Quarterly plan</figcaption>');
		await editor.destroy();
	});

	it('row 9673 / reference-editor#9213: imageStyle remains enabled while selection is inside a caption', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageStyle, ImageCaption, Undo]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>Caption text</figcaption></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = [...image.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_CAPTION,
		) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(caption, 'end')));
		await flushCommandRefresh();

		expect(editor.commands.get('imageStyle')?.isEnabled).toBe(true);
		await editor.destroy();
	});

	it('row 9751 / reference-editor#9322: undo reverts an imageStyle command as one change', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageStyle, Undo]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('imageStyle', { value: 'side' });
		expect(image.getAttribute(IMAGE_STYLE)).toBe('side');

		editor.execute('undo');
		expect(image.getAttribute(IMAGE_STYLE)).toBeUndefined();
		expect(editor.getData()).not.toContain('image-style-side');
		await editor.destroy();
	});

	it('upcasts captioned styled and resized block images without dropping optional attrs', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageResize, ImageStyle, ImageCaption, Undo]);
		editor.setData(
			`<figure class="image image-style-side"><img src="${PNG}" style="width:120px" alt=""><figcaption>Quarterly plan</figcaption></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('120px');
		expect(image.getAttribute(IMAGE_STYLE)).toBe('side');
		expect(
			[...image.getChildren()].some(child => child instanceof model.Element && child.name === IMAGE_CAPTION),
		).toBe(true);

		const data = editor.getData();
		expect(data).toContain('image-style-side');
		expect(data).toContain('width:120px');
		expect(data).toContain('<figcaption>Quarterly plan</figcaption>');
		await editor.destroy();
	});
});
