// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { Table } from '../../table/src/index.js';
import { HardBreak } from '../../hard-break/dist/index.js';
import { Clipboard } from '../../clipboard/src/index.js';
import { TestEditor } from './_helpers.js';
import {
	IMAGE_BLOCK,
	IMAGE_ALT,
	IMAGE_HEIGHT_ATTRIBUTE,
	IMAGE_INLINE,
	IMAGE_LONGDESC,
	IMAGE_SIZES,
	IMAGE_SRC,
	IMAGE_SRCSET,
	IMAGE_UPLOAD_ID,
	IMAGE_UPLOAD_STATUS,
	IMAGE_WIDTH_ATTRIBUTE,
	Image,
	findImageByUploadId,
	normalizeImageSource,
	normalizeImageSrcset,
	type ImageUploadAdapterFactory,
} from '../src/index.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==';

class ConsumeImageSrcPlugin extends Plugin {
	static override readonly pluginName = 'ConsumeImageSrcPlugin';

	override init(): void {
		this.editor.conversion.upcast.onElement(
			'img',
			({ element, consumable }) => {
				consumable.consume(element, 'attribute:src');
				return null;
			},
			priorities.highest,
		);
	}
}

class CustomImageClassPlugin extends Plugin {
	static override readonly pluginName = 'CustomImageClassPlugin';

	override afterInit(): void {
		this.editor.model.schema.extend(IMAGE_INLINE, { allowAttributes: 'class' });
		this.editor.model.schema.extend(IMAGE_BLOCK, { allowAttributes: 'class' });
	}
}

class UploadExtraAttributePlugin extends Plugin {
	static override readonly pluginName = 'UploadExtraAttributePlugin';

	override afterInit(): void {
		this.editor.model.schema.extend(IMAGE_BLOCK, { allowAttributes: 'customAttr' });
		this.editor.model.schema.extend(IMAGE_INLINE, { allowAttributes: 'customAttr' });
	}
}

function createImageAndHtmlPasteEvent(html: string, plainText = ''): ClipboardEvent {
	const file = new File(['png'], 'word-clipboard.png', { type: 'image/png' });
	return createSingleImageFilePasteEvent(file, html, plainText);
}

function createSingleImageFilePasteEvent(file: File, html = '', plainText = ''): ClipboardEvent {
	const fileItem = {
		kind: 'file',
		type: file.type,
		getAsFile: () => file,
	};

	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: {
				length: 1,
				item: (index: number) => (index === 0 ? file : null),
			},
			items: {
				0: fileItem,
				length: 1,
			},
			getData: (type: string) => {
				if (type === 'text/html') return html;
				if (type === 'text/plain') return plainText;
				return '';
			},
			setData: vi.fn(),
		},
	} as unknown as ClipboardEvent;
}

function createClipboardTransferEvent(initialData: Record<string, string> = {}): ClipboardEvent & {
	readonly written: Map<string, string>;
} {
	const written = new Map(Object.entries(initialData));
	return {
		written,
		defaultPrevented: false,
		preventDefault: vi.fn(),
		clipboardData: {
			files: { length: 0, item: () => null },
			items: { length: 0 },
			getData: vi.fn((type: string) => written.get(type) ?? ''),
			setData: vi.fn((type: string, value: string) => {
				written.set(type, value);
			}),
		},
	} as unknown as ClipboardEvent & { readonly written: Map<string, string> };
}

function findViewImage(element: view.ViewElement | null | undefined): view.ViewElement | null {
	if (!element) return null;
	if (element.name === 'img') return element;
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		const nested = findViewImage(child);
		if (nested) return nested;
	}
	return null;
}

describe('Image', () => {
	it('drops pasted width when ImageResize is not loaded', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:120px"></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.hasAttribute('width')).toBe(false);
		await editor.destroy();
	});

	it('round-trips block figure images as clean data', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).name).toBe(IMAGE_BLOCK);
		await editor.destroy();
	});

	it('row 13075 / reference-editor#14201: preserves intrinsic width and height attributes from image data', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" width="640" height="480" alt="pixel"></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_WIDTH_ATTRIBUTE)).toBe('640');
		expect(image.getAttribute(IMAGE_HEIGHT_ATTRIBUTE)).toBe('480');
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt="pixel" width="640" height="480" loading="lazy"></figure>`,
		);
		await editor.destroy();
	});

	it('row 15250 / reference-editor#17865: data images with intrinsic dimensions default to lazy loading', async () => {
		const editor = await TestEditor.create();
		editor.setData('<figure class="image"><img src="/uploads/pixel.png" width="640" height="480" alt="pixel"></figure>');

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/uploads/pixel.png" alt="pixel" width="640" height="480" loading="lazy"></figure>',
		);
		await editor.destroy();
	});

	it('row 13973 / reference-editor#15591: insertImage does not invent width or height attributes by default', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.hasAttribute(IMAGE_WIDTH_ATTRIBUTE)).toBe(false);
		expect(image.hasAttribute(IMAGE_HEIGHT_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure><p></p>`);
		await editor.destroy();
	});

	it('row 14651 / reference-editor#16697: imageInsert source does not add aspect-ratio or dimensions unless requested', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('imageInsert', { source: '/images/img.jpg' });

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(IMAGE_SRC)).toBe('/images/img.jpg');
		expect(image.hasAttribute(IMAGE_WIDTH_ATTRIBUTE)).toBe(false);
		expect(image.hasAttribute(IMAGE_HEIGHT_ATTRIBUTE)).toBe(false);
		expect(String(image.getAttribute('style') ?? '')).not.toMatch(/aspect-ratio/i);
		expect(editor.getData()).toBe('<figure class="image"><img src="/images/img.jpg" alt=""></figure><p></p>');
		await editor.destroy();
	});

	it('row 13299 / reference-editor#14542: editing view constrains wide images without freezing intrinsic height', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" width="640" height="480" alt="pixel"></figure>`);
		editor.editing.forceRender();

		const img = findViewImage(editor.editing.view.getRoot('main'));

		expect(img?.getAttribute('width')).toBe('640');
		expect(img?.getAttribute('height')).toBe('480');
		expect(img?.getAttribute('style')).toContain('max-width:100%');
		expect(img?.getAttribute('style')).toContain('height:auto');
		await editor.destroy();
	});

	it('row 12215 / reference-editor#12811: upcasts display:block img elements as block images', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p><img src="${PNG}" alt="pixel" style="display: block"></p>`);

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(IMAGE_BLOCK);
		await editor.destroy();
	});

	it('row 11278 / reference-editor#11511: GHS does not strip base64 image src when Image is also loaded', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'img', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, Image],
		);

		editor.setData(`<p><img src="${PNG}" alt="pixel"></p>`);

		expect(editor.getData()).toBe(`<p><img src="${PNG}" alt="pixel"></p>`);
		await editor.destroy();
	});

	it('row 11666 / reference-editor#12037: GHS img style allowance does not break inline image upcast', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'img', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, Image],
		);

		editor.setData(`<p>A<img src="${PNG}" style="width: 25px" alt="pixel">B</p>`);

		expect(editor.getData()).toBe(`<p>A<img src="${PNG}" alt="pixel">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = paragraph.getChild(1) as model.Element;
		expect(inline.name).toBe(IMAGE_INLINE);
		await editor.destroy();
	});

	it('row 15328 / reference-editor#18037: SVG <image> elements are preserved as SVG content, not converted to HTML <img>', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [
						{ name: 'svg', attributes: true, styles: true },
						{ name: 'image', attributes: true, styles: true },
						{ name: 'foreignObject', attributes: true, styles: true },
						{ name: 'p', attributes: true, styles: true },
						{ name: 'span', attributes: true, styles: true },
					],
				},
			},
			[Paragraph, GeneralHtmlSupport, Image],
		);

		editor.setData(
			'<svg style="position:absolute;width:6.6pt;height:11pt">' +
				'<image stroke="null" stroke-width="1px" width="100%" height="100%">' +
				'<foreignObject width="100%" height="100%">' +
				'<p style="min-height:10.15pt;line-height:10.15pt;margin-left:1pt">' +
				'<span style="font-family:Calibri;min-height:9pt;font-size:9pt">2</span>' +
				'</p>' +
				'</foreignObject>' +
				'</image>' +
				'</svg>',
		);

		const data = editor.getData();
		const lowerData = data.toLowerCase();
		expect(lowerData).toContain('<svg');
		expect(lowerData).toContain('<image');
		expect(lowerData).toContain('<foreignobject');
		expect(data).toContain('>2</span>');
		expect(lowerData).not.toContain('<img');
		await editor.destroy();
	});

	it('row 13206 / reference-editor#14397: loading inline images emits imageInline insert changes', async () => {
		const editor = await TestEditor.create();
		const insertedNames: string[] = [];
		editor.model.on('change:data', (_info, payload) => {
			insertedNames.push(
				...(payload as model.ChangeDataPayload).changes
					.filter(change => change.type === 'insert')
					.map(change => change.name),
			);
		});

		editor.setData(`<p><img src="${PNG}" alt="pixel"></p>`);

		expect(insertedNames).toContain(IMAGE_INLINE);
		expect(editor.getData()).toBe(`<p><img src="${PNG}" alt="pixel"></p>`);
		await editor.destroy();
	});

	it('row 11290 / reference-editor#11530: image upcast consumes src instead of leaking it into GHS data', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'img', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, Image],
		);

		editor.setData(`<figure class="image"><img src="${PNG}" data-extra="kept-by-ghs-if-unconsumed"></figure>`);

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		expect(editor.getData()).not.toContain('data-extra');
		await editor.destroy();
	});

	it('row 10691 / reference-editor#10695: block image elementName config can use picture instead of figure', async () => {
		const editor = await TestEditor.create({ image: { block: { elementName: 'picture' } } });

		editor.setData(`<picture class="image"><img src="${PNG}" alt="pixel"></picture>`);

		expect(editor.getData()).toBe(`<picture class="image"><img src="${PNG}" alt="pixel"></picture>`);
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(IMAGE_BLOCK);
		await editor.destroy();
	});

	it('row 9944 / reference-editor#9619: a plain figure-wrapped image is upcast as a block image', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure><img src="${PNG}"></figure>`);

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(IMAGE_BLOCK);
		await editor.destroy();
	});

	it('round-trips safe responsive image source attributes', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<figure class="image"><img src="/images/original.png" srcset="/images/320.png 320w, javascript:alert(1) 640w, /images/960.png 960w" sizes="(max-width: 960px) 100vw, 960px"></figure>',
		);

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/images/original.png" srcset="/images/320.png 320w, /images/960.png 960w" sizes="(max-width: 960px) 100vw, 960px" alt=""></figure>',
		);
		await editor.destroy();
	});

	it('reverse row 29336 / tinymce#8688: preserves a blob src with a data-image srcset candidate', async () => {
		const editor = await TestEditor.create();
		const src = 'blob:https://example.test/abc';

		editor.setData(`<figure class="image"><img src="${src}" srcset="${PNG} 1x" sizes="100vw"></figure>`);

		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${src}" srcset="${PNG} 1x" sizes="100vw" alt=""></figure>`,
		);
		expect(normalizeImageSrcset(`${PNG} 1x`)).toBe(`${PNG} 1x`);
		await editor.destroy();
	});

	it('row 10977 / reference-editor#11088: configured source policy blocks image src and srcset candidates', async () => {
		const editor = await TestEditor.create({
			image: {
				sourcePolicy: {
					allow: [/^https:\/\/assets\.example\.com\//],
				},
			},
		});
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('insertImage', { src: 'https://evil.example.com/photo.png' });
		expect(editor.getData()).toBe('<p></p>');

		editor.execute('insertImage', {
			src: 'https://assets.example.com/photo.png',
			srcset: 'https://evil.example.com/320.png 320w, https://assets.example.com/960.png 960w',
		});

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="https://assets.example.com/photo.png" srcset="https://assets.example.com/960.png 960w" alt=""></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 10751 / reference-editor#10784: round-trips lazy/eager image loading attributes', async () => {
		const editor = await TestEditor.create();
		editor.setData('<figure class="image"><img src="/images/photo.png" loading="lazy"></figure>');

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/images/photo.png" loading="lazy" alt=""></figure>',
		);

		editor.execute('insertImage', { src: '/images/eager.png', loading: 'eager' });

		expect(editor.getData()).toContain('<img src="/images/eager.png" loading="eager" alt="">');
		await editor.destroy();
	});

	it('row 10354 / reference-editor#10193: preserves percent-encoded hash characters in image src URLs', async () => {
		const editor = await TestEditor.create();
		const src = 'https://cdn.example.test/assets/photo%2359.png?cache=%23v1';

		editor.setData(`<figure class="image"><img src="${src}" alt="hash"></figure>`);

		expect(editor.getData()).toBe(`<figure class="image"><img src="${src}" alt="hash"></figure>`);
		await editor.destroy();
	});

	it('row 7406 / reference-editor#5973: drops invalid zero-width srcset candidates instead of rendering a redundant 0w path', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<figure class="image"><img src="http://api.localhost/1576292047597-pexels-photo-414612.jpeg" srcset="http://api.localhost/1576292047597-pexels-photo-414612.jpeg 0w"></figure>',
		);

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="http://api.localhost/1576292047597-pexels-photo-414612.jpeg" alt=""></figure>',
		);
		await editor.destroy();
	});

	it('round-trips inline images inside paragraphs', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>A<img src="${JPG}" alt="inline">B</p>`);

		expect(editor.getData()).toBe(`<p>A<img src="${JPG}" alt="inline">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		);
		expect(inline).toBeDefined();
		await editor.destroy();
	});

	it('row 13535 / reference-editor#14900: preserves a schema-allowed custom class on inline images', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, CustomImageClassPlugin]);

		editor.setData(`<p>A<img src="${PNG}" alt="inline" class="img-fluid responsive">B</p>`);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = paragraph.getChild(1) as model.Element;
		expect(inline.name).toBe(IMAGE_INLINE);
		expect(inline.getAttribute('class')).toBe('img-fluid responsive');
		expect(editor.getData()).toBe(`<p>A<img src="${PNG}" alt="inline" class="img-fluid responsive">B</p>`);
		await editor.destroy();
	});

	it('row 13535 / reference-editor#14900: preserves a schema-allowed custom class on block images', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, CustomImageClassPlugin]);

		editor.setData(`<figure class="image"><img src="${PNG}" alt="block" class="hero-image responsive"></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute('class')).toBe('hero-image responsive');
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt="block" class="hero-image responsive"></figure>`,
		);
		await editor.destroy();
	});

	it('row 11357 / reference-editor#11619: inline image widgets are width constrained inside table cells', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, Image]);
		editor.setData(`<table><tr><td><p><img src="${JPG}" alt="inline"></p></td></tr></table>`);
		editor.editing.forceRender();

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		const inline = paragraph.getChild(0) as model.Element;
		const wrapper = editor.editing.conversion.mapper.toViewElement(inline);

		expect(inline.name).toBe(IMAGE_INLINE);
		expect(wrapper?.name).toBe('span');
		expect(String(wrapper?.getAttribute('style'))).toContain('max-width:100%');
		expect(String(findViewImage(wrapper)?.getAttribute('style'))).toContain('max-width:100%');
		await editor.destroy();
	});

	it('row 11688 / reference-editor#12071: block image widgets are width constrained inside table cells', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, Image]);
		editor.setData('<table><tr><td><p></p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('insertImage', { src: PNG, alt: 'large' });
		editor.editing.forceRender();

		const image = [...cell.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_BLOCK,
		) as model.Element | undefined;

		expect(image?.name).toBe(IMAGE_BLOCK);
		const widget = editor.editing.conversion.mapper.toViewElement(image!);
		expect(widget?.name).toBe('figure');
		expect(String(widget?.getAttribute('style'))).toContain('max-width:100%');
		expect(String(widget?.getAttribute('style'))).toContain('box-sizing:border-box');
		expect(String(findViewImage(widget)?.getAttribute('style'))).toContain('max-width:100%');
		await editor.destroy();
	});

	it('row 11143 / reference-editor#11327: upcast skips image src consumed by a higher-priority converter', async () => {
		const editor = await TestEditor.create({}, [...TestEditor.builtinPlugins, ConsumeImageSrcPlugin]);
		editor.setData(`<p>A<img src="${JPG}" alt="inline">B</p>`);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element | undefined;

		expect(inline).toBeDefined();
		expect(inline?.hasAttribute(IMAGE_SRC)).toBe(false);
		expect(editor.getData()).toBe('<p>A<img alt="inline">B</p>');
		await editor.destroy();
	});

	it('row 10890 / reference-editor#10965: an empty inline image is preserved as a visible editing placeholder', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before<img alt="empty">After</p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element | undefined;
		expect(inline).toBeDefined();
		expect(editor.getData()).toBe('<p>Before<img alt="empty">After</p>');

		editor.editing.forceRender();
		const wrapper = editor.editing.conversion.mapper.toViewElement(inline!);
		const viewImage = findViewImage(wrapper);
		expect(viewImage?.getAttribute('data-editor-clone-empty-image')).toBe('true');
		expect(String(viewImage?.getAttribute('style'))).toContain('min-width:24px');
		await editor.destroy();
	});

	it('inserts a block image and leaves a following paragraph for caret continuity', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		expect(editor.getData()).toBe(
			`<p>Before</p><figure class="image"><img src="${PNG}" alt="pixel"></figure><p></p>`,
		);
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 14381 / reference-editor#16244: inserting an image at a before-widget position does not replace the widget', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, Table]);
		editor.setData('<table><tbody><tr><td><p>A</p></td></tr></tbody></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionBefore(table)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt="pixel"></figure><p></p><table><tr><td><p>A</p></td></tr></table>`,
		);
		expect((editor.model.getRoot('main')!.getChild(2) as model.Element).name).toBe('table');
		await editor.destroy();
	});

	it('row 13701 / reference-editor#15158: insertImage defaults to a block image even from the middle of text', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>abcd</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure><p>abcd</p>`);
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(IMAGE_BLOCK);
		await editor.destroy();
	});

	it('row 13658 / reference-editor#15088: imported pasted image markup keeps intrinsic width and height attributes', async () => {
		const editor = await TestEditor.create();

		editor.setData(`<figure class="image"><img src="${PNG}" width="320" height="180" alt="pasted"></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_WIDTH_ATTRIBUTE)).toBe('320');
		expect(image.getAttribute(IMAGE_HEIGHT_ATTRIBUTE)).toBe('180');
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt="pasted" width="320" height="180" loading="lazy"></figure>`,
		);
		await editor.destroy();
	});

	it('row 13716 / reference-editor#15179: replacing image source clears stale aspect-ratio metadata', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="old"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(image));
			writer.setAttribute('aspectRatio', '1 / 2', image);
			writer.setAttribute('style', 'aspect-ratio:1 / 2;width:100%', image);
			writer.setAttribute('htmlAttributes', { style: 'aspect-ratio: 1 / 2; color: red', 'data-id': 'image' }, image);
		});

		editor.execute('replaceImageSource', { src: '/images/landscape.png', alt: 'new' });

		expect(image.hasAttribute('aspectRatio')).toBe(false);
		expect(String(image.getAttribute('style') ?? '')).not.toMatch(/aspect-ratio/i);
		expect(image.getAttribute('style')).toBe('width:100%');
		expect(image.getAttribute('htmlAttributes')).toEqual({ style: 'color: red', 'data-id': 'image' });
		expect(editor.getData()).toBe('<figure class="image"><img src="/images/landscape.png" alt="new"></figure>');
		await editor.destroy();
	});

	it('row 15156 / reference-editor#17670: replacing image source without a new alt keeps the existing alt text', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="descriptive alt"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		editor.execute('replaceImageSource', { src: '/images/replacement.png' });

		expect(image.getAttribute(IMAGE_ALT)).toBe('descriptive alt');
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/images/replacement.png" alt="descriptive alt"></figure>',
		);
		await editor.destroy();
	});

	it('row 11209 / reference-editor#11405: imageInsert appends subsequent sources instead of overwriting earlier images', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const first = '/images/first.png';
		const second = '/images/second.png';

		editor.execute('imageInsert', { source: [{ src: first, alt: 'first' }] });
		editor.execute('imageInsert', { source: [{ src: second, alt: 'second' }] });

		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${first}" alt="first"></figure>` +
				`<figure class="image"><img src="${second}" alt="second"></figure><p></p>`,
		);
		await editor.destroy();
	});

	it('replaces an empty selected paragraph with a block image instead of leaving a blank spacer', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 0)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure><p></p>`);
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(IMAGE_BLOCK);
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 8079 / reference-editor#6665: a lone image keeps an editable paragraph after it for new content', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure><p></p>`);
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 8124 / reference-editor#6707: image command does not throw in a custom root', async () => {
		const editor = await TestEditor.create();
		editor.model.schema.register('DocumentTitle', {
			isLimit: true,
			allowChildren: '$block',
		});
		const titleRoot = editor.model.createRoot('DocumentTitle', 'title');
		editor.model.change(writer => {
			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, titleRoot, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});
		const command = editor.commands.get('insertImage')!;

		expect(() => command.refresh()).not.toThrow();
		expect(() => editor.execute('insertImage', { src: PNG })).not.toThrow();
		expect([...titleRoot.getChildren()].map(child => (child as model.Element).name)).toContain('paragraph');
		await editor.destroy();
	});

	it('inserts a block image before a paragraph when the caret is in the middle of that paragraph', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>abcd</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 2)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure><p>abcd</p>`);
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).name).toBe(IMAGE_BLOCK);
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 11991 / reference-editor#12509: inserts a block image at the caret in a paragraph with multiple soft breaks', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HardBreak, Image]);
		editor.setData('<p><br><br><br><br></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		expect(editor.getData()).toBe(
			`<p><br><br></p><figure class="image"><img src="${PNG}" alt="pixel"></figure><p><br><br></p>`,
		);
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect((root.getChild(1) as model.Element).name).toBe(IMAGE_BLOCK);
		expect((root.getChild(2) as model.Element).name).toBe('paragraph');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(2));
		await editor.destroy();
	});

	it('inserts inline images at a text split point without dropping text attributes', async () => {
		const editor = await TestEditor.create();
		editor.model.schema.extend('$text', { allowAttributes: 'bold' });
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setAttribute('bold', true, writer.createRangeIn(paragraph));
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});

		editor.execute('insertImage', { src: PNG, inline: true });

		const children = [...paragraph.getChildren()];
		expect(children).toHaveLength(3);
		expect(children[0]).toBeInstanceOf(model.Text);
		expect((children[0] as model.Text).data).toBe('He');
		expect((children[0] as model.Text).getAttribute('bold')).toBe(true);
		expect((children[1] as model.Element).name).toBe(IMAGE_INLINE);
		expect((children[2] as model.Text).data).toBe('llo');
		expect((children[2] as model.Text).getAttribute('bold')).toBe(true);
		expect(editor.getData()).toBe(`<p>He<img src="${PNG}" alt="">llo</p>`);
		await editor.destroy();
	});

	it('registers a compact image toolbar control', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('insertImage')).toBe(true);
		const button = editor.ui.componentFactory.create('insertImage');
		button.render();
		expect(button.element?.querySelector('button[aria-label="Insert image via URL"]')).not.toBeNull();
		expect(button.element?.querySelector('svg')).not.toBeNull();
		expect(button.element?.querySelector('.ck-button__label')?.getAttribute('aria-hidden')).toBe('true');
		await editor.destroy();
	});

	it('rejects script-like image sources before they enter the model', async () => {
		expect(normalizeImageSource('javascript:alert(1)')).toBeNull();
		expect(normalizeImageSource('data:text/html;base64,PHNjcmlwdD4=')).toBeNull();
		expect(normalizeImageSource(PNG)).toBe(PNG);
	});

	it('row 12102 / reference-editor#12654: upload completion writes the final image only, without stray SVG markup', async () => {
		let observedUploadId = '';
		const adapter: ImageUploadAdapterFactory = context => {
			observedUploadId = context.uploadId;
			context.update({ loaded: 1, total: 2 });
			return {
				async upload() {
					return { src: '/uploads/pixel.png', alt: 'uploaded pixel' };
				},
			};
		};
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});
		editor.setData('<p>Before</p>');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(p, 'end')));

		const file = new File(['png'], 'pixel.png', { type: 'image/png' });
		const result = (await editor.execute('uploadImage', { file, previewSrc: PNG })) as { src: string };

		expect(result.src).toBe('/uploads/pixel.png');
		expect(editor.getData()).toBe(
			'<p>Before</p><figure class="image"><img src="/uploads/pixel.png" alt="uploaded pixel"></figure><p></p>',
		);
		expect(editor.getData()).not.toContain('<svg');
		expect(observedUploadId).toMatch(/^img-/);
		expect(findImageByUploadId(editor.model, observedUploadId)).toBeNull();
		await editor.destroy();
	});

	it('row 14883 / reference-editor#17116: upload completion propagates adapter-provided model attributes allowed by schema', async () => {
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				return { src: '/uploads/pixel.png', alt: 'uploaded pixel', customAttr: 'ticket-42' } as any;
			},
		});
		const editor = await TestEditor.create(
			{
				image: {
					upload: {
						adapter,
					},
				},
			},
			[Paragraph, Image, UploadExtraAttributePlugin],
		);

		await editor.execute('uploadImage', { file: new File(['png'], 'pixel.png', { type: 'image/png' }), previewSrc: PNG });

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute('customAttr')).toBe('ticket-42');
		expect(image.getAttribute(IMAGE_SRC)).toBe('/uploads/pixel.png');
		await editor.destroy();
	});

	it('row 13076 / reference-editor#14202: upload completion writes adapter-provided intrinsic dimensions', async () => {
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				return { src: '/uploads/pixel.png', alt: 'uploaded pixel', width: 640, height: '480' };
			},
		});
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});

		const file = new File(['png'], 'pixel.png', { type: 'image/png' });
		await editor.execute('uploadImage', { file, previewSrc: PNG });

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_WIDTH_ATTRIBUTE)).toBe('640');
		expect(image.getAttribute(IMAGE_HEIGHT_ATTRIBUTE)).toBe('480');
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/uploads/pixel.png" alt="uploaded pixel" width="640" height="480" loading="lazy"></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 13113 / reference-editor#14263: round-trips safe image longdesc URLs for complex images', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="chart" longdesc="/descriptions/chart.html"></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_LONGDESC)).toBe('/descriptions/chart.html');
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt="chart" longdesc="/descriptions/chart.html"></figure>`,
		);

		editor.execute('insertImage', { src: '/images/complex.png', alt: 'complex', longdesc: '#complex-desc' });
		expect(editor.getData()).toContain('<img src="/images/complex.png" alt="complex" longdesc="#complex-desc">');
		await editor.destroy();
	});

	it('row 13662 / reference-editor#15093: replacing responsive image URL clears stale responsive and CKBox identity data', async () => {
		const editor = await TestEditor.create();
		editor.model.schema.extend(IMAGE_BLOCK, { allowAttributes: 'ckboxImageId' });
		editor.setData(
			'<figure class="image"><img src="/images/responsive.png" ' +
				'srcset="/images/responsive-320.png 320w, /images/responsive-640.png 640w" ' +
				'sizes="100vw" alt="responsive"></figure>',
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setAttribute(IMAGE_UPLOAD_ID, 'upload-1', image);
			writer.setAttribute(IMAGE_UPLOAD_STATUS, 'complete', image);
			writer.setAttribute('ckboxImageId', 'asset-1', image);
			writer.setSelection(writer.createRangeOn(image));
		});

		editor.execute('replaceImageSource', { src: '/images/replaced.png', alt: 'replaced' });

		expect(image.getAttribute(IMAGE_SRC)).toBe('/images/replaced.png');
		expect(image.getAttribute(IMAGE_ALT)).toBe('replaced');
		expect(image.hasAttribute(IMAGE_SRCSET)).toBe(false);
		expect(image.hasAttribute(IMAGE_SIZES)).toBe(false);
		expect(image.hasAttribute(IMAGE_UPLOAD_ID)).toBe(false);
		expect(image.hasAttribute(IMAGE_UPLOAD_STATUS)).toBe(false);
		expect(image.hasAttribute('ckboxImageId')).toBe(false);
		expect(editor.getData()).toBe('<figure class="image"><img src="/images/replaced.png" alt="replaced"></figure>');
		await editor.destroy();
	});

	it('row 13113 / reference-editor#14263: drops script-like image longdesc values before data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="chart" longdesc="javascript:alert(1)"></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.hasAttribute(IMAGE_LONGDESC)).toBe(false);
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="chart"></figure>`);
		await editor.destroy();
	});

	it('row 13113 / reference-editor#14263: upload completion can preserve adapter-provided longdesc', async () => {
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				return { src: '/uploads/complex.png', alt: 'complex', longdesc: '/descriptions/uploaded.html' };
			},
		});
		const editor = await TestEditor.create({ image: { upload: { adapter } } });

		await editor.execute('uploadImage', { file: new File(['png'], 'complex.png', { type: 'image/png' }), previewSrc: PNG });

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/uploads/complex.png" alt="complex" longdesc="/descriptions/uploaded.html"></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 11053 / reference-editor#11053: accepts upload adapter srcset maps with density descriptors', async () => {
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				return {
					src: '/uploads/pixel.png',
					srcset: {
						'2x': '/uploads/pixel@2x.png',
						'3x': '/uploads/pixel@3x.png',
						'960w': '/uploads/pixel-960.png',
					},
				};
			},
		});
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});

		const file = new File(['png'], 'pixel.png', { type: 'image/png' });
		await editor.execute('uploadImage', { file, previewSrc: PNG });

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/uploads/pixel.png" srcset="/uploads/pixel@2x.png 2x, /uploads/pixel@3x.png 3x, /uploads/pixel-960.png 960w" alt=""></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 11673 / reference-editor#12050: pasted standalone image files are inserted as block images by default', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const event = createImageAndHtmlPasteEvent('', '');

		editor.editing.view.fire('paste', event);
		for (let i = 0; i < 20 && !editor.getData().includes('<figure class="image">'); i++) {
			await new Promise<void>(resolve => setTimeout(resolve, 5));
		}

		const root = editor.model.getRoot('main')!;
		const image = root.getChild(1) as model.Element;
		expect(event.preventDefault).toHaveBeenCalled();
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(editor.getData()).toContain('<figure class="image"><img src="data:image/png;base64,');
		await editor.destroy();
	});

	it('row 12965 / reference-editor#14013: pasted SVG files are routed through the upload adapter', async () => {
		const adapter = vi.fn<ImageUploadAdapterFactory>(() => ({
			async upload() {
				return { src: '/uploads/icon.svg', alt: 'Uploaded icon' };
			},
		}));
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});
		const file = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'icon.svg', {
			type: 'image/svg+xml',
		});
		const event = createSingleImageFilePasteEvent(file);

		editor.editing.view.fire('paste', event);
		for (let i = 0; i < 20 && !editor.getData().includes('/uploads/icon.svg'); i++) {
			await new Promise<void>(resolve => setTimeout(resolve, 5));
		}

		expect(event.preventDefault).toHaveBeenCalled();
		expect(adapter).toHaveBeenCalledTimes(1);
		expect(adapter.mock.calls[0]?.[0].file).toBe(file);
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/uploads/icon.svg" alt="Uploaded icon"></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 12973 / reference-editor#14024: removes the preview placeholder when an upload fails', async () => {
		let observedUploadId = '';
		const adapter: ImageUploadAdapterFactory = context => {
			observedUploadId = context.uploadId;
			context.update({ percent: 33 });
			return {
				async upload() {
					throw new Error('network down');
				},
			};
		};
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});
		editor.setData('<p></p>');

		const file = new File(['png'], 'pixel.png', { type: 'image/png' });
		const result = (await editor.execute('uploadImage', { file, previewSrc: PNG })) as null;
		const image = findImageByUploadId(editor.model, observedUploadId);

		expect(result).toBeNull();
		expect(image).toBeNull();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 13225 / reference-editor#14427: unsupported upload files emit an actionable event instead of failing silently', async () => {
		const editor = await TestEditor.create();
		const file = new File(['%PDF-1.7'], 'not-an-image.pdf', { type: 'application/pdf' });
		const unsupportedEvents: Array<{ readonly file?: File; readonly message?: string; readonly reason?: string }> = [];
		editor.on('imageUpload:unsupportedFile', (_info, payload) => {
			unsupportedEvents.push(payload as (typeof unsupportedEvents)[number]);
		});

		const result = await editor.execute('uploadImage', { file });

		expect(result).toBeNull();
		expect(unsupportedEvents).toHaveLength(1);
		expect(unsupportedEvents[0]?.file).toBe(file);
		expect(unsupportedEvents[0]?.reason).toBe('invalid-type');
		expect(unsupportedEvents[0]?.message).toMatch(/unsupported/i);
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 13011 / reference-editor#14101: accepts legacy upload adapter responses with url', async () => {
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				return {
					uploaded: true,
					url: '/storage/uploads/1683780734.png',
					fileName: '1683780734.png',
				} as never;
			},
		});
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});

		const result = (await editor.execute('uploadImage', {
			file: new File(['png'], 'pic.png', { type: 'image/png' }),
			previewSrc: PNG,
		})) as { src: string };

		expect(result.src).toBe('/storage/uploads/1683780734.png');
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/storage/uploads/1683780734.png" alt=""></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 11608 / reference-editor#11953: moving an uploading image keeps the upload placeholder alive until completion', async () => {
		let observedUploadId = '';
		let release!: () => void;
		const adapter: ImageUploadAdapterFactory = context => {
			observedUploadId = context.uploadId;
			return {
				async upload() {
					await new Promise<void>(resolve => {
						release = resolve;
					});
					return { src: '/uploads/moved.png', alt: 'moved upload' };
				},
			};
		};
		const editor = await TestEditor.create({ image: { upload: { adapter } } });
		editor.setData('<p>Before</p><p>After</p>');
		const first = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		const file = new File(['png'], 'moved.png', { type: 'image/png' });
		const pending = editor.execute('uploadImage', { file, previewSrc: PNG }) as Promise<{ src: string } | null>;
		await Promise.resolve();
		const image = findImageByUploadId(editor.model, observedUploadId)!;
		editor.model.change(writer => {
			writer.move(writer.createRangeOn(image), writer.createPositionAt(root, 'end'));
		});

		release();
		await expect(pending).resolves.toMatchObject({ src: '/uploads/moved.png' });

		expect(findImageByUploadId(editor.model, observedUploadId)).toBeNull();
		expect(editor.getData()).toBe(
			'<p>Before</p><p>After</p><figure class="image"><img src="/uploads/moved.png" alt="moved upload"></figure>',
		);
		await editor.destroy();
	});

	it('row 14800 / reference-editor#16967: dragging a pending upload does not delete the uploading image', async () => {
		let observedUploadId = '';
		let release!: () => void;
		const adapter: ImageUploadAdapterFactory = context => {
			observedUploadId = context.uploadId;
			return {
				async upload() {
					await new Promise<void>(resolve => {
						release = resolve;
					});
					return { src: '/uploads/dragged.png', alt: 'dragged upload' };
				},
			};
		};
		const editor = await TestEditor.create({ image: { upload: { adapter } } });
		editor.setData('<p>Before</p><p>After</p>');
		const first = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		const pending = editor.execute('uploadImage', {
			file: new File(['png'], 'dragged.png', { type: 'image/png' }),
			previewSrc: PNG,
		}) as Promise<{ src: string } | null>;
		await Promise.resolve();
		const image = findImageByUploadId(editor.model, observedUploadId)!;
		expect(image.getAttribute(IMAGE_UPLOAD_STATUS)).toBe('uploading');

		editor.model.change(writer => {
			writer.move(writer.createRangeOn(image), writer.createPositionAt(root, 'end'));
		});

		expect(findImageByUploadId(editor.model, observedUploadId)).not.toBeNull();
		release();
		await expect(pending).resolves.toMatchObject({ src: '/uploads/dragged.png' });
		expect(editor.getData()).toBe(
			'<p>Before</p><p>After</p><figure class="image"><img src="/uploads/dragged.png" alt="dragged upload"></figure>',
		);
		await editor.destroy();
	});

	it('row 15127 / reference-editor#17628: cut/paste keeps a pending image upload attached to its pasted placeholder', async () => {
		let observedUploadId = '';
		let release!: () => void;
		const adapter: ImageUploadAdapterFactory = context => {
			observedUploadId = context.uploadId;
			return {
				async upload() {
					await new Promise<void>(resolve => {
						release = resolve;
					});
					return { src: '/uploads/cut-pasted.png', alt: 'cut pasted upload' };
				},
			};
		};
		const editor = await TestEditor.create({ image: { upload: { adapter } } }, [Paragraph, Image, Clipboard]);
		editor.setData('<p>Before</p><p>After</p>');
		const first = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		const pending = editor.execute('uploadImage', {
			file: new File(['png'], 'cut-pasted.png', { type: 'image/png' }),
			previewSrc: PNG,
		}) as Promise<{ src: string } | null>;
		await Promise.resolve();
		expect(findImageByUploadId(editor.model, observedUploadId)?.getAttribute(IMAGE_UPLOAD_STATUS)).toBe('uploading');

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(root, 0), writer.createPositionAt(root, root.childCount)));
		});
		const cut = createClipboardTransferEvent();
		editor.editing.view.fire('cut', cut);
		const html = cut.written.get('text/html') ?? '';
		expect(html).toContain('data-editor-clone-upload-id');
		expect(findImageByUploadId(editor.model, observedUploadId)).toBeNull();

		editor.editing.view.fire('paste', createClipboardTransferEvent({ 'text/html': html, 'text/plain': 'Before\nAfter' }));
		expect(findImageByUploadId(editor.model, observedUploadId)?.getAttribute(IMAGE_UPLOAD_STATUS)).toBe('uploading');

		release();
		await expect(pending).resolves.toMatchObject({ src: '/uploads/cut-pasted.png' });
		expect(editor.getData()).toBe(
			'<p></p><p>Before</p><figure class="image"><img src="/uploads/cut-pasted.png" alt="cut pasted upload"></figure><p>After</p>',
		);
		await editor.destroy();
	});

	it('aborts an in-flight upload and marks the placeholder without leaking upload attributes to data', async () => {
		let observedUploadId = '';
		let abortCalled = false;
		let release!: () => void;
		const adapter: ImageUploadAdapterFactory = context => {
			observedUploadId = context.uploadId;
			return {
				async upload() {
					await new Promise<void>(resolve => {
						release = resolve;
					});
					return { src: '/uploads/late.png' };
				},
				abort() {
					abortCalled = true;
					release();
				},
			};
		};
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});

		const file = new File(['png'], 'pixel.png', { type: 'image/png' });
		const pending = editor.execute('uploadImage', { file, previewSrc: PNG }) as Promise<null>;
		await Promise.resolve();
		expect(editor.execute('abortImageUpload', { uploadId: observedUploadId })).toBe(true);
		await pending;
		const image = findImageByUploadId(editor.model, observedUploadId);

		expect(abortCalled).toBe(true);
		expect(image).toBeNull();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 11946 / reference-editor#12450: exposes a toolbar control to cancel a selected in-flight upload', async () => {
		let observedUploadId = '';
		let abortCalled = false;
		let release!: () => void;
		const adapter: ImageUploadAdapterFactory = context => {
			observedUploadId = context.uploadId;
			return {
				async upload() {
					await new Promise<void>(resolve => {
						release = resolve;
					});
					return { src: '/uploads/late.png' };
				},
				abort() {
					abortCalled = true;
					release();
				},
			};
		};
		const editor = await TestEditor.create({ image: { upload: { adapter } } });
		expect(editor.ui.componentFactory.has('abortImageUpload')).toBe(true);
		const cancelUpload = editor.ui.componentFactory.create('abortImageUpload');
		cancelUpload.render();
		const button = cancelUpload.element as HTMLButtonElement;
		expect(button.getAttribute('aria-label')).toBe('Cancel image upload');

		const pending = editor.execute('uploadImage', {
			file: new File(['png'], 'pixel.png', { type: 'image/png' }),
			previewSrc: PNG,
		}) as Promise<null>;
		await Promise.resolve();
		const image = findImageByUploadId(editor.model, observedUploadId)!;
		expect(image.getAttribute(IMAGE_UPLOAD_ID)).toBe(observedUploadId);
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionBefore(image));
		});
		editor.commands.get('abortImageUpload')?.refresh();
		await Promise.resolve();

		expect(cancelUpload.get('isEnabled')).toBe(true);
		button.click();
		await pending;

		expect(abortCalled).toBe(true);
		expect(findImageByUploadId(editor.model, observedUploadId)).toBeNull();
		expect(editor.getData()).toBe('<p></p>');
		cancelUpload.destroy();
		await editor.destroy();
	});

	it('does not intercept rich HTML clipboard payloads that also include image files', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const event = createImageAndHtmlPasteEvent(
			'<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p class="MsoNormal">Quarterly Word text<o:p></o:p></p></body></html>',
			'Quarterly Word text',
		);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 11004 / reference-editor#11136: Safari image paste falls back to the file when HTML loses img src', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const event = createImageAndHtmlPasteEvent('<img alt="copied from Chrome">');

		editor.editing.view.fire('paste', event);
		for (let i = 0; i < 20 && editor.getData() === '<p></p>'; i++) {
			await new Promise<void>(resolve => setTimeout(resolve, 5));
		}

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toContain('<figure class="image"><img src="data:image/png;base64,');
		await editor.destroy();
	});

	it('reads the clipboard files collection once when pasting an image file (#10287)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		let filesReadCount = 0;
		const file = new File(['png'], 'large.png', { type: 'image/png' });
		const event = {
			preventDefault: vi.fn(),
			clipboardData: {
				get files() {
					filesReadCount++;
					return {
						length: 1,
						item: (index: number) => (index === 0 ? file : null),
					};
				},
				get items() {
					return { length: 0 };
				},
				getData: () => '',
				setData: vi.fn(),
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(filesReadCount).toBe(1);
		await editor.destroy();
	});

	it('row 10420 / reference-editor#10287: image paste reads clipboard files collection only once', async () => {
		const editor = await TestEditor.create();
		const file = new File(['png'], 'large.png', { type: 'image/png' });
		let filesReads = 0;
		const event = {
			preventDefault: vi.fn(),
			clipboardData: {
				get files() {
					filesReads++;
					return {
						length: 1,
						item: (index: number) => (index === 0 ? file : null),
					};
				},
				items: {
					length: 0,
				},
				getData: () => '',
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('paste', event);
		await Promise.resolve();

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(filesReads).toBe(1);
		await editor.destroy();
	});
});
