// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { setData, waitForClassicEditor } from './helpers/classic-editor.js';

interface StickyToolbarProbeEditor {
	readonly ui: {
		readonly view: {
			readonly element: HTMLElement;
			readonly editableView: { readonly element: HTMLElement };
			readonly toolbar: { readonly element: HTMLElement };
			setInlineMode(top: number): void;
		};
	};
}

test.describe('reverse corpus row 29726 / tinymce#9664', () => {
	test('sticky toolbar follows page scroll without a click and releases at the editor boundary', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			Array.from({ length: 45 }, (_, index) => `<p>Sticky toolbar boundary paragraph ${index + 1}</p>`).join(''),
		);

		const initial = await page.evaluate(() => {
			const editor = (window as Window & { editor: StickyToolbarProbeEditor }).editor;
			const root = editor.ui.view.element;
			const editable = editor.ui.view.editableView.element;
			const after = document.createElement('div');
			after.dataset.stickyToolbarAfterSpacer = 'true';
			after.style.height = '1400px';
			root.after(after);
			editable.style.minHeight = '1200px';
			editor.ui.view.setInlineMode(12);
			const toolbar = editor.ui.view.toolbar.element;
			return {
				activeTag: document.activeElement?.tagName ?? '',
				rootTop: root.getBoundingClientRect().top,
				toolbarTop: toolbar.getBoundingClientRect().top,
				toolbarDocumentTop: toolbar.getBoundingClientRect().top + window.scrollY,
			};
		});

		expect(initial.activeTag).not.toBe('BUTTON');
		expect(initial.toolbarTop).toBeGreaterThanOrEqual(initial.rootTop);

		const stuck = await page.evaluate(async toolbarDocumentTop => {
			window.scrollTo({ top: toolbarDocumentTop + 180, behavior: 'instant' });
			await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
			const editor = (window as Window & { editor: StickyToolbarProbeEditor }).editor;
			const toolbar = editor.ui.view.toolbar.element;
			const root = editor.ui.view.element;
			return {
				activeTag: document.activeElement?.tagName ?? '',
				toolbarTop: toolbar.getBoundingClientRect().top,
				rootBottom: root.getBoundingClientRect().bottom,
				toolbarBottom: toolbar.getBoundingClientRect().bottom,
			};
		}, initial.toolbarDocumentTop);

		expect(stuck.activeTag).not.toBe('BUTTON');
		expect(stuck.toolbarTop).toBeCloseTo(12, 0);
		expect(stuck.toolbarBottom).toBeLessThan(stuck.rootBottom);

		const released = await page.evaluate(async () => {
			const editor = (window as Window & { editor: StickyToolbarProbeEditor }).editor;
			const root = editor.ui.view.element;
			const rootDocumentBottom = root.getBoundingClientRect().bottom + window.scrollY;
			window.scrollTo({ top: rootDocumentBottom + 100, behavior: 'instant' });
			await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
			const toolbar = editor.ui.view.toolbar.element;
			return {
				toolbarBottom: toolbar.getBoundingClientRect().bottom,
				rootBottom: root.getBoundingClientRect().bottom,
			};
		});

		expect(released.toolbarBottom).toBeLessThan(12);
		expect(released.toolbarBottom).toBeLessThanOrEqual(released.rootBottom);
	});
});
