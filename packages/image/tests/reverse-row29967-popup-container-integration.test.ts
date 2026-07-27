// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { bindPopupPortalEditor } from '../../ui/src/popupcontainer.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 29967 / tinymce#10435 built-in image popup container', () => {
	it('mounts the image URL popup inside the configured fullscreen element', async () => {
		const fullscreen = document.createElement('div');
		fullscreen.id = 'editor-fullscreen';
		document.body.append(fullscreen);
		const editor = await TestEditor.create({
			ui: {
				popupContainer: fullscreen,
				popupZIndex: 7000,
			},
		});
		const dialog = editor.ui.componentFactory.create('insertImage') as unknown as {
			element: HTMLElement | null;
			render(): void;
			open(): void;
			close(): void;
			destroy(): void;
		};
		bindPopupPortalEditor(dialog as never, editor);
		dialog.render();
		document.body.append(dialog.element!);

		dialog.open();
		await Promise.resolve();
		const panel = fullscreen.querySelector<HTMLElement>('.ck-image-insert-url-dialog__panel');
		expect(panel).not.toBeNull();
		expect(panel?.dataset.editorClonePopupPortal).toBe('true');
		expect(panel?.style.position).toBe('fixed');
		expect(panel?.style.zIndex).toBe('7000');

		dialog.close();
		await Promise.resolve();
		expect(dialog.element?.querySelector('.ck-image-insert-url-dialog__panel')).not.toBeNull();
		expect(fullscreen.querySelector('.ck-image-insert-url-dialog__panel')).toBeNull();
		dialog.destroy();
		await editor.destroy();
		fullscreen.remove();
	});
});
