// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { IMAGE_BLOCK, IMAGE_INLINE, IMAGE_UPLOAD_STATUS, Image } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { RemoveFormatEditing } from '@editor-clone/remove-format';
import { Undo } from '@editor-clone/undo';
import { BlockQuote } from '../../block-quote/dist/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { RESIZE_CORNERS } from '../src/constants.js';
import { ImageResize, IMAGE_HEIGHT, IMAGE_WIDTH } from '../src/index.js';
import {
	findImageWidgetDom,
	countViewResizeHandles,
	findImageDomForModel,
	findImgViewElement,
	findWidgetViewElement,
	measureContainerWidth,
} from '../src/imageresizeutils.js';
import { flushCommandRefresh, MountedTestEditor, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

type ResizeEditingInternals = {
	_drag: {
		image: model.Element;
		corner: string;
		startPointerX: number;
		startWidthPx: number;
		modelWidthAtStart: string | null;
		startHeightPx?: number | null;
		modelHeightAtStart?: string | null;
	} | null;
	_handlePointerMove(event: PointerEvent): void;
	_handlePointerUp(event: PointerEvent): void;
};

function getResizeEditing(editor: TestEditor): ResizeEditingInternals {
	return editor.plugins.get('ImageResizeEditing') as unknown as ResizeEditingInternals;
}

function countCornerHandlesOnWidget(editor: TestEditor, image: model.Element): number {
	return countViewResizeHandles(editor.editing.mapper, image);
}

describe('ImageResize', () => {
	it('round-trips block image width through data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:120px"></figure>`);

		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" style="width:120px" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('120px');
		await editor.destroy();
	});

	it('row 11592 / reference-editor#11930: loading ImageResize without an explicit Image plugin bootstraps image schema', async () => {
		let editor: TestEditor | null = null;
		await expect(
			TestEditor.create({ initialData: `<figure class="image"><img src="${PNG}"></figure>` }, [
				Paragraph,
				ImageResize,
			]).then(created => {
				editor = created;
			}),
		).resolves.toBeUndefined();

		expect(editor!.model.schema.isRegistered('image')).toBe(true);
		expect(editor!.commands.get('resizeImage')).toBeDefined();
		expect(editor!.getData()).toContain(PNG);
		await editor!.destroy();
	});

	it('row 13695 / reference-editor#15148: inserted block images default to half-width when ImageResize is enabled', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('insertImage', { src: PNG, alt: 'pixel' });

		const image = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('50%');
		expect(editor.getData()).toContain(`style="width:50%"`);
		await editor.destroy();
	});

	it('row 10785 / reference-editor#10837: resized image data keeps width on img instead of figure for email-safe output', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.execute('resizeImage', { width: '140px', image });

		const data = editor.getData();
		expect(data).toContain('<figure class="image"><img ');
		expect(data).toContain('style="width:140px"');
		expect(data).toContain('alt="pixel"');
		expect(data).not.toContain('<figure class="image" style=');
		await editor.destroy();
	});

	it('row 12840 / reference-editor#13817: browser output for resized block images constrains the img element', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="large"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.execute('resizeImage', { width: '64%', image });

		const data = editor.getData();
		expect(data).toContain('<figure class="image"><img ');
		expect(data).toContain('style="width:64%"');
		expect(data).not.toContain('<figure class="image image_resized"');
		expect(data).not.toContain('<figure class="image" style=');
		await editor.destroy();
	});

	it('row 10786 / reference-editor#10838: pasted resized image dimensions are captured from Google Docs-style img markup', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:320px;height:180px" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('320px');
		expect(image.getAttribute(IMAGE_HEIGHT)).toBe('180px');
		const data = editor.getData();
		expect(data).toContain('style="width:320px;height:180px"');
		expect(data).toContain('alt="pixel"');
		await editor.destroy();
	});

	it('row 15054 / reference-editor#17441: resized figure width wins over full-width img styling on upcast', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image image_resized" style="clear: both;margin: 0.9em auto;max-width: 100%;width: 5.15%;">` +
				`<img src="${PNG}" width="258" height="233" style="display:block;height:auto;max-width:100%;min-width:100%;width:100%;aspect-ratio:258/233" alt="pixel">` +
				'</figure>',
		);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('5.15%');
		const data = editor.getData();
		expect(data).toContain('style="width:5.15%"');
		expect(data).not.toContain('width:100%');
		await editor.destroy();
	});

	it('row 15529 / reference-editor#18416: unitless inline image width is interpreted as pixels', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="aspect-ratio:600/70;width:500;" width="600" height="70" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('500px');
		const data = editor.getData();
		expect(data).toContain('style="width:500px"');
		expect(data).toContain('height="70"');
		expect(data).not.toContain('style="width:600px"');
		await editor.destroy();
	});

	it('row 15463 / reference-editor#18287: image resize width is consumed by ImageResize instead of leaking to GHS', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /^(figure|img)$/i, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, Image, ImageResize, Undo],
		);
		editor.setData(
			`<figure class="image image_resized" style="width:45%;max-width:100%"><img src="${PNG}" alt="pixel" style="width:100%"></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('45%');
		expect(image.hasAttribute('htmlAttributes')).toBe(false);
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel" style="width:45%"></figure>`);
		await editor.destroy();
	});

	it('row 13175 / reference-editor#14357: upcasts style height as a resized image height', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="height:180px" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(image.getAttribute(IMAGE_HEIGHT)).toBe('180px');
		const data = editor.getData();
		expect(data).toContain(`src="${PNG}"`);
		expect(data).toContain('style="height:180px"');
		expect(data).toContain('alt="pixel"');
		await editor.destroy();
	});

	it('row 13175 / reference-editor#14357: resizeImage command can persist width and height together', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.execute('resizeImage', { width: '320px', height: '180px', image });

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('320px');
		expect(image.getAttribute(IMAGE_HEIGHT)).toBe('180px');
		const data = editor.getData();
		expect(data).toContain(`src="${PNG}"`);
		expect(data).toContain('style="width:320px;height:180px"');
		expect(data).toContain('alt="pixel"');
		await editor.destroy();
	});

	it('row 13308 / reference-editor#14557: resizing an image records both width and height when dimensions are known', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.execute('resizeImage', { width: '640px', height: '480px', image });

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('640px');
		expect(image.getAttribute(IMAGE_HEIGHT)).toBe('480px');
		expect(editor.getData()).toContain('style="width:640px;height:480px"');
		await editor.destroy();
	});

	it('omits empty style attribute when image has no width', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		expect(editor.getData()).not.toContain('style=""');
		await editor.destroy();
	});

	it('row 9008 / reference-editor#8270: malformed resized figures without img are ignored without crashing', async () => {
		const editor = await TestEditor.create();

		expect(() =>
			editor.setData('<figure class="image image_resized" style="width:331px;"></figure>'),
		).not.toThrow();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('round-trips inline image width inside a paragraph', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>A<img src="${PNG}" style="width:90px" alt="inline">B</p>`);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		expect(inline.getAttribute(IMAGE_WIDTH)).toBe('90px');
		expect(editor.getData()).toContain('width:90px');
		await editor.destroy();
	});

	it('persists resizeImage as a single undoable width attribute', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		expect(editor.commands.get('resizeImage')?.isEnabled).toBe(true);

		editor.execute('resizeImage', { width: '80px', image });
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('80px');
		expect(editor.getData()).toContain('width:80px');

		await flushCommandRefresh();
		expect(editor.commands.get('undo')?.isEnabled).toBe(true);
		editor.execute('undo');
		expect(image.hasAttribute(IMAGE_WIDTH)).toBe(false);
		await editor.destroy();
	});

	it('row 9951 / reference-editor#9628: resizeImage command enforces the configured minimum width in the model', async () => {
		const editor = await TestEditor.create({ image: { resize: { minWidthPx: 20 } } });
		editor.setData(`<figure class="image"><img src="${PNG}"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('resizeImage', { width: '1px', image });

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('20px');
		expect(editor.getData()).toContain('width:20px');
		await editor.destroy();
	});

	it('row 9993 / reference-editor#9684: removeFormat does not clear resized image width', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageResize, RemoveFormatEditing]);
		editor.setData('<figure class="image"><img src="/pixel.png" style="width:120px" alt=""></figure>');
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		editor.execute('removeFormat');

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('120px');
		expect(editor.getData()).toBe('<figure class="image"><img src="/pixel.png" style="width:120px" alt=""></figure>');
		await editor.destroy();
	});

	it('disables resize while an image is uploading', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setAttribute(IMAGE_UPLOAD_STATUS, 'uploading', image);
			writer.setSelection(writer.createRangeOn(image));
		});
		await flushCommandRefresh();

		expect(editor.commands.get('resizeImage')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('row 9191 / reference-editor#8544: forced-disabled resizeImage command removes handles and blocks pointer resizing', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:100px"></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		expect(countCornerHandlesOnWidget(editor, image)).toBe(RESIZE_CORNERS.length);

		editor.commands.get('resizeImage')?.forceDisabled('row-9191');
		await flushCommandRefresh();

		expect(editor.commands.get('resizeImage')?.isEnabled).toBe(false);
		expect(countCornerHandlesOnWidget(editor, image)).toBe(0);

		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 100,
			startWidthPx: 100,
			modelWidthAtStart: '100px',
		};
		plugin._handlePointerUp({ clientX: 180, button: 0, preventDefault() {} } as PointerEvent);

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('100px');
		await editor.destroy();
	});

	it('row 11563 / reference-editor#11891: read-only mode hides image resize handles', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:100px"></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		expect(countCornerHandlesOnWidget(editor, image)).toBe(RESIZE_CORNERS.length);

		editor.enableReadOnlyMode('row-11563');
		await flushCommandRefresh();

		expect(editor.commands.get('resizeImage')?.isEnabled).toBe(false);
		expect(countCornerHandlesOnWidget(editor, image)).toBe(0);
		await editor.destroy();
	});

	it('clears handles on the previous image when selection moves to another image', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image"><img src="${PNG}"></figure><figure class="image"><img src="${PNG}" alt="second"></figure>`,
		);
		editor.editing.forceRender();
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const second = root.getChild(1) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(first)));
		await flushCommandRefresh();
		expect(countCornerHandlesOnWidget(editor, first)).toBe(RESIZE_CORNERS.length);
		expect(countCornerHandlesOnWidget(editor, second)).toBe(0);

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(second)));
		await flushCommandRefresh();
		expect(countCornerHandlesOnWidget(editor, first)).toBe(0);
		expect(countCornerHandlesOnWidget(editor, second)).toBe(RESIZE_CORNERS.length);
		await editor.destroy();
	});

	it('does not scan the view subtree to clear handles when no image is tracked', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p>');
		const editing = getResizeEditing(editor) as ResizeEditingInternals & {
			_clearResizeHandles: () => void;
		};
		let clears = 0;
		const original = editing._clearResizeHandles.bind(editing);
		editing._clearResizeHandles = () => {
			clears += 1;
			original();
		};
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.insertText('!', {}, paragraph, 'end'));

		expect(clears).toBe(0);
		await editor.destroy();
	});

	it('renders four corner handles on a selected block image view widget', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}"></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(findWidgetViewElement(editor.editing.mapper, image)).not.toBeNull();
		expect(countCornerHandlesOnWidget(editor, image)).toBe(RESIZE_CORNERS.length);
		await editor.destroy();
	});

	it('re-applies selected image resize handles to the current editing view after a forced render', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:120px"></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		expect(countCornerHandlesOnWidget(editor, image)).toBe(RESIZE_CORNERS.length);

		editor.editing.forceRender();

		expect(findWidgetViewElement(editor.editing.mapper, image)).not.toBeNull();
		expect(countCornerHandlesOnWidget(editor, image)).toBe(RESIZE_CORNERS.length);
		await editor.destroy();
	});

	it('renders four corner handles on a selected inline image view widget', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>Text<img src="${PNG}" alt="inline">Tail</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		await flushCommandRefresh();

		expect(countCornerHandlesOnWidget(editor, inline)).toBe(RESIZE_CORNERS.length);
		await editor.destroy();
	});

	it('nudges width with Shift+ArrowRight on the selected image', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:100px"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }),
		);
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('105px');
		await editor.destroy();
	});

	it('nudges percent widths when resize unit is percent', async () => {
		const editor = await TestEditor.create({ image: { resize: { unit: '%', stepPercent: 5 } } });
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:40%"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }),
		);
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('45%');
		await editor.destroy();
	});

	it('row 6812 / reference-editor#5190: first percent resize uses the rendered image width, not a side-style maximum', async () => {
		const editor = await MountedTestEditor.create({ image: { resize: { unit: '%' } } });
		editor.setData(`<figure class="image image-style-side"><img src="${PNG}"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 100,
			startWidthPx: 120,
			modelWidthAtStart: null,
		};

		plugin._handlePointerUp({ clientX: 180, button: 0, preventDefault() {} } as PointerEvent);

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('33.3%');
		await editor.destroy();
	});

	it('row 13403 / reference-editor#14698: percent resize drag preview uses percent units instead of jumping through px', async () => {
		const editor = await MountedTestEditor.create({ image: { resize: { unit: '%' } } });
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:40%"></figure>`);
		editor.editableElement.style.width = '300px';
		Object.defineProperty(editor.editableElement, 'clientWidth', { configurable: true, value: 300 });
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 100,
			startWidthPx: 120,
			modelWidthAtStart: '40%',
		};

		plugin._handlePointerMove({ clientX: 130, button: 0, preventDefault() {} } as PointerEvent);

		const previewStyle = findImgViewElement(findWidgetViewElement(editor.editing.mapper, image))?.getAttribute(
			'style',
		);
		expect(previewStyle).toContain('width:50%');
		expect(previewStyle).not.toContain('width:150px');
		await editor.destroy();
	});

	it('row 14357 / reference-editor#16208: shrinking preview stops changing once the minimum image width is reached', async () => {
		const editor = await MountedTestEditor.create({
			image: { resize: { unit: '%', minWidthPx: 20, minWidthPercent: 2 } },
		});
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:50%"></figure>`);
		editor.editableElement.style.width = '200px';
		Object.defineProperty(editor.editableElement, 'clientWidth', { configurable: true, value: 200 });
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 100,
			startWidthPx: 100,
			modelWidthAtStart: '50%',
		};

		plugin._handlePointerMove({ clientX: -200, button: 0, preventDefault() {} } as PointerEvent);
		const styleAtMinimum = findImgViewElement(findWidgetViewElement(editor.editing.mapper, image))?.getAttribute(
			'style',
		);
		plugin._handlePointerMove({ clientX: -600, button: 0, preventDefault() {} } as PointerEvent);
		const stylePastMinimum = findImgViewElement(findWidgetViewElement(editor.editing.mapper, image))?.getAttribute(
			'style',
		);

		expect(styleAtMinimum).toContain('width:10%');
		expect(stylePastMinimum).toBe(styleAtMinimum);
		await editor.destroy();
	});

	it('row 6840 / reference-editor#5195: clicking a resize handle without dragging does not change image width', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:120px"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 100,
			startWidthPx: 120,
			modelWidthAtStart: '120px',
		};

		plugin._handlePointerUp({ clientX: 100, button: 0, preventDefault() {} } as PointerEvent);

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('120px');
		expect(editor.getData()).toContain('width:120px');
		await editor.destroy();
	});

	it('row 13651 / reference-editor#15081: dragging an inline image southeast handle left makes it smaller, not larger', async () => {
		const editor = await TestEditor.create({ image: { resize: { minWidthPx: 20 } } });
		editor.setData(`<p>A<img src="${PNG}" style="width:120px;height:60px" alt="inline">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const image = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 200,
			startWidthPx: 120,
			startHeightPx: 60,
			modelWidthAtStart: '120px',
			modelHeightAtStart: '60px',
		};

		plugin._handlePointerUp({ clientX: 150, button: 0, preventDefault() {} } as PointerEvent);

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('70px');
		expect(image.getAttribute(IMAGE_HEIGHT)).toBe('35px');
		expect(editor.getData()).toContain('style="width:70px;height:35px"');
		await editor.destroy();
	});

	it('row 13248 / reference-editor#14461: pointer resizing preserves image aspect ratio when a model height exists', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:120px;height:60px" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 100,
			startWidthPx: 120,
			startHeightPx: 60,
			modelWidthAtStart: '120px',
			modelHeightAtStart: '60px',
		};

		plugin._handlePointerUp({ clientX: 220, button: 0, preventDefault() {} } as PointerEvent);

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('240px');
		expect(image.getAttribute(IMAGE_HEIGHT)).toBe('120px');
		expect(editor.getData()).toContain('style="width:240px;height:120px"');
		await editor.destroy();
	});

	it('row 13273 / reference-editor#14501: image resize still persists after saved HTML is loaded again', async () => {
		const firstEditor = await TestEditor.create();
		firstEditor.setData(`<figure class="image"><img src="${PNG}" style="width:120px" alt="pixel"></figure>`);
		const saved = firstEditor.getData();
		await firstEditor.destroy();

		const editor = await TestEditor.create();
		editor.setData(saved);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		editor.execute('resizeImage', { width: '240px', image });

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('240px');
		expect(editor.getData()).toContain('style="width:240px"');
		expect(editor.getData()).not.toContain('data-editor-clone-widget');
		await editor.destroy();
	});

	it('row 13618 / reference-editor#15028: resized image dimensions survive saving and reloading article HTML', async () => {
		const firstEditor = await TestEditor.create();
		firstEditor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		const image = firstEditor.model.getRoot('main')!.getChild(0) as model.Element;

		firstEditor.execute('resizeImage', { width: '240px', height: '120px', image });
		const saved = firstEditor.getData();
		await firstEditor.destroy();

		const editor = await TestEditor.create();
		editor.setData(saved);
		const reloadedImage = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(reloadedImage.getAttribute(IMAGE_WIDTH)).toBe('240px');
		expect(reloadedImage.getAttribute(IMAGE_HEIGHT)).toBe('120px');
		expect(editor.getData()).toContain('style="width:240px;height:120px"');
		await editor.destroy();
	});

	it('Escape during drag reverts preview without changing model width', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:100px"></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 0,
			startWidthPx: 100,
			modelWidthAtStart: '100px',
		};
		editor.editing.view.change(writer => {
			const img = findImgViewElement(findWidgetViewElement(editor.editing.mapper, image));
			if (img) writer.setAttribute(img, 'style', 'width:160px;max-width:100%;height:auto');
		});

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('100px');
		const previewStyle = findImgViewElement(findWidgetViewElement(editor.editing.mapper, image))?.getAttribute(
			'style',
		);
		expect(previewStyle).toContain('width:100px');
		await editor.destroy();
	});

	it('pointerup with zero delta skips model write and reverts preview', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}"></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const plugin = getResizeEditing(editor);
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 120,
			startWidthPx: 80,
			modelWidthAtStart: null,
		};
		editor.editing.view.change(writer => {
			const img = findImgViewElement(findWidgetViewElement(editor.editing.mapper, image));
			if (img) writer.setAttribute(img, 'style', 'width:120px;max-width:100%;height:auto');
		});

		plugin._handlePointerUp({ clientX: 120, button: 0, preventDefault() {} } as PointerEvent);
		expect(image.hasAttribute(IMAGE_WIDTH)).toBe(false);
		await editor.destroy();
	});

	it('resolves nested block image DOM via mapper instead of root child index', async () => {
		const editor = await MountedTestEditor.create({}, [Paragraph, Image, ImageResize, Undo, BlockQuote]);
		editor.setData(
			'<blockquote><figure class="image"><img src="' +
				PNG +
				'" style="width:60px" alt="nested"></figure></blockquote>' +
				'<figure class="image"><img src="' +
				PNG +
				'" style="width:120px" alt="root"></figure>',
		);
		const nested = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0) as model.Element;
		const rootImage = editor.model.getRoot('main')!.getChild(1) as model.Element;

		const nestedDom = findImageDomForModel(editor, nested);
		const rootDom = findImageDomForModel(editor, rootImage);
		expect(nestedDom?.getAttribute('alt')).toBe('nested');
		expect(rootDom?.getAttribute('alt')).toBe('root');
		expect(nestedDom).not.toBe(rootDom);
		await editor.destroy();
	});

	it('measures container width relative to the editable host for nested images', async () => {
		const editor = await MountedTestEditor.create({}, [Paragraph, Image, ImageResize, Undo, BlockQuote]);
		editor.editableElement.style.width = '400px';
		editor.setData(
			'<blockquote><figure class="image"><img src="' +
				PNG +
				'" style="width:60px" alt="nested"></figure></blockquote>',
		);
		editor.editing.forceRender();

		const nested = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0) as model.Element;
		expect(findImageWidgetDom(editor, nested)).not.toBeNull();
		// happy-dom reports 0 layout widths; fallback container width is used for percent math.
		expect(measureContainerWidth(editor, nested)).toBe(600);
		await editor.destroy();
	});
});
