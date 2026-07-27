// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { IMAGE_WIDTH } from '../src/index.js';
import { MountedTestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

interface ResizeEditingProbe {
	_drag: {
		image: model.Element;
		corner: 'se';
		startPointerX: number;
		startWidthPx: number;
		modelWidthAtStart: string | null;
		startHeightPx: number | null;
		modelHeightAtStart: string | null;
	} | null;
	_handlePointerUp(event: PointerEvent): void;
}

describe('reverse row 29806 / tinymce#9857 image drag restriction', () => {
	it('clamps pointer drag and direct command widths to the visible editable width', async () => {
		const editor = await MountedTestEditor.create({
			image: { resize: { restrictToContainer: true } },
		});
		Object.defineProperty(editor.editableElement, 'clientWidth', {
			configurable: true,
			value: 320,
		});
		editor.setData(`<figure class="image"><img src="${PNG}" style="width:120px"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const plugin = editor.plugins.get('ImageResizeEditing') as unknown as ResizeEditingProbe;
		plugin._drag = {
			image,
			corner: 'se',
			startPointerX: 0,
			startWidthPx: 120,
			modelWidthAtStart: '120px',
			startHeightPx: null,
			modelHeightAtStart: null,
		};

		plugin._handlePointerUp({
			clientX: 900,
			button: 0,
			preventDefault() {},
		} as PointerEvent);
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('320px');

		editor.execute('resizeImage', { image, width: '900px' });
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('320px');

		editor.execute('resizeImage', { image, width: '180%' });
		expect(image.getAttribute(IMAGE_WIDTH)).toBe('100%');
		await editor.destroy();
	});
});
