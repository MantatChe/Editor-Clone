// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { Image } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { IMAGE_RESIZE_HANDLE_ATTR, RESIZE_CORNERS } from '../src/constants.js';
import { ImageResize } from '../src/index.js';
import { findWidgetViewElement } from '../src/imageresizeutils.js';
import { flushCommandRefresh, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 29582 / tinymce#9283 resize handle role', () => {
	it('renders image resize handles with an explicit accessible button role', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageResize]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		editor.editing.forceRender();
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const widget = findWidgetViewElement(editor.editing.mapper, image)!;
		const handles = [...widget.getChildren()].filter(
			(child): child is view.UIElement =>
				child instanceof view.UIElement && child.getAttribute(IMAGE_RESIZE_HANDLE_ATTR) !== undefined,
		);

		expect(handles).toHaveLength(RESIZE_CORNERS.length);
		for (const handle of handles) {
			expect(handle.getAttribute('role')).toBe('button');
			expect(handle.getAttribute('tabindex')).toBe('0');
			expect(String(handle.getAttribute('aria-label'))).toContain('Resize image');
		}
		await editor.destroy();
	});
});
