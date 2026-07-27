// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	clickImageWidget,
	clickToolbarDialogApply,
	dragResizeHandle,
	editable,
	expectEditorHtmlIsParseable,
	fillImageAltDialog,
	fillImageLinkBalloon,
	flushEditorCommands,
	getData,
	selectBlockRange,
	selectModelElement,
	selectToolbarOption,
	setSelectionInBlock,
} from './helpers/classic-editor.js';
import { selectFirstTableCellRange } from './helpers/table-context.js';
import {
	bootEditor,
	clickPointerCenter,
	editorToolbar,
	expectEditorEffects,
	setData,
} from './helpers/toolbar-pointer.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAWElEQVR42u3PQQ0AIBDAMMC/58MCP7KkVbDXdrszp04C+DPgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHg+SUwATzNImtWAAAAAElFTkSuQmCC';

const COMBINED_DOCUMENT =
	`<h2>Quarterly report</h2>` +
	`<p><strong>Summary</strong> with ` +
	`<span style="font-family: Georgia, serif; color: #ff0000; background-color: #fff59d">red highlight</span> ` +
	`and <a href="https://example.com">external link</a>.</p>` +
	`<ul><li>North region</li><li>South region</li></ul>` +
	`<table><caption>Metrics</caption><tr><th scope="col"><p>Metric</p></th><td><p>42</p></td></tr><tr><td><p>Notes</p></td><td><p>Stable</p></td></tr></table>` +
	`<figure class="image"><img src="${PNG}" alt="chart probe"></figure>` +
	`<p>See <a href="#appendix">appendix</a> for details.</p>`;

async function pointerToolbar(page: import('@playwright/test').Page, label: string): Promise<void> {
	await clickPointerCenter(page, editorToolbar(page).locator(`button[aria-label="${label}"]`));
	await flushEditorCommands(page);
}

async function openFindReplacePanel(page: import('@playwright/test').Page): Promise<void> {
	await clickPointerCenter(page, page.locator('.ck-find-and-replace > button[aria-label="Find and replace"]'));
	await expect(page.locator('.ck-find-and-replace__panel:not([hidden])')).toBeVisible();
}

async function selectBlockImageIndex(page: import('@playwright/test').Page): Promise<number> {
	return page.evaluate(() => {
		const root = (
			window as Window & {
				editor: {
					model: {
						getRoot: (name: string) => {
							childCount: number;
							getChild: (index: number) => { name: string };
						};
					};
				};
			}
		).editor.model.getRoot('main');
		for (let index = 0; index < root.childCount; index++) {
			if (root.getChild(index).name === 'image') return index;
		}
		throw new Error('block image missing from combined document');
	});
}

test.describe('cross-phase composition functional gate', () => {
	test('combined document round-trips without losing structures', async ({ page }) => {
		await bootEditor(page);
		await setData(page, COMBINED_DOCUMENT);

		await expectEditorEffects(page, {
			dataContains: [
				'<h2>Quarterly report</h2>',
				'<strong>Summary</strong>',
				'color: #ff0000',
				'background-color: #fff59d',
				'href="https://example.com"',
				'<ul>',
				'<li>North region</li>',
				'<table>',
				'<caption>Metrics</caption>',
				'<figure class="image">',
				'alt="chart probe"',
				'href="#appendix"',
			],
			domSelectors: [
				{ selector: 'h2' },
				{ selector: 'span[style*="color: #ff0000"]' },
				{ selector: 'table caption' },
				{ selector: 'figure.image img' },
				{ selector: 'a[href="#appendix"]' },
			],
		});

		const roundTrip = await getData(page);
		await setData(page, roundTrip);
		await expectEditorEffects(page, {
			dataContains: ['<strong>Summary</strong>', '<table>', '<figure class="image">', 'red highlight'],
		});
		await expectEditorHtmlIsParseable(page);
	});

	test('dropdown-applied block and inline styles survive one heading serialization round-trip', async ({ page }) => {
		await bootEditor(page);
		await setData(page, '<p>Styled target</p>');

		await setSelectionInBlock(page, 0, 'end');
		await selectToolbarOption(page, 'Heading', 'heading2');
		await selectToolbarOption(page, 'Alignment', 'center');
		await selectToolbarOption(page, 'Line height', '2');
		await selectToolbarOption(page, 'Style', 'heading-accent');

		for (const [label, value] of [
			['Font Family', 'Georgia, serif'],
			['Font Size', '28px'],
			['Font Color', '#ff0000'],
			['Background Color', '#ffff00'],
			['Highlight', 'yellowMarker'],
			['Text language', 'fr'],
		] as const) {
			await selectBlockRange(page, 0, 0, 6);
			await selectToolbarOption(page, label, value);
		}

		const data = await getData(page);
		for (const fragment of [
			'<h2',
			'class="editor-style-heading-accent"',
			'text-align:center',
			'line-height:2',
			'font-family: Georgia, serif',
			'font-size: 28px',
			'color: #ff0000',
			'background-color: #ffff00',
			'ck-highlight-marker-yellow',
			'lang="fr"',
			'dir="ltr"',
			'Styled',
		]) {
			expect(data, `initial getData keeps ${fragment}`).toContain(fragment);
		}

		await setData(page, data);
		const roundTrip = await getData(page);
		for (const fragment of [
			'class="editor-style-heading-accent"',
			'text-align:center',
			'line-height:2',
			'font-family: Georgia, serif',
			'font-size: 28px',
			'color: #ff0000',
			'background-color: #ffff00',
			'ck-highlight-marker-yellow',
			'lang="fr"',
			'dir="ltr"',
			'Styled',
		]) {
			expect(roundTrip, `round-trip getData keeps ${fragment}`).toContain(fragment);
		}
		await expectEditorHtmlIsParseable(page);
	});

	test('toolbar actions stay coherent inside a mixed document', async ({ page }) => {
		await bootEditor(page);
		await setData(page, COMBINED_DOCUMENT);

		await selectFirstTableCellRange(page, 0, 6);
		await pointerToolbar(page, 'Bold');
		await expectEditorEffects(page, {
			dataContains: ['<strong>Metric</strong>', 'red highlight', '<figure class="image">'],
			domSelectors: [{ selector: 'table strong' }],
		});

		const imageIndex = await selectBlockImageIndex(page);
		await selectModelElement(page, imageIndex);
		await expectEditorEffects(page, {
			dataContains: ['alt="chart probe"'],
			domSelectors: [{ selector: 'figure.image img[alt="chart probe"]' }],
		});

		await openFindReplacePanel(page);
		await page.locator('input[aria-label="Find text"]').fill('Stable');
		await page.locator('input[aria-label="Replacement text"]').fill('Verified');
		await clickPointerCenter(page, page.locator('.ck-find-and-replace__panel button[aria-label="Find"]'));
		await clickPointerCenter(page, page.locator('.ck-find-and-replace__panel button[aria-label="Replace"]'));
		await expectEditorEffects(page, {
			dataContains: ['<strong>Metric</strong>', 'Verified', '<figure class="image">'],
			dataExcludes: ['>Stable<'],
		});

		await expectEditorHtmlIsParseable(page);
	});

	test('undo restores combined document after in-table edit', async ({ page }) => {
		await bootEditor(page);
		await setData(page, COMBINED_DOCUMENT);
		const before = await getData(page);

		await selectFirstTableCellRange(page, 0, 6);
		await pointerToolbar(page, 'Bold');
		await expectEditorEffects(page, { dataContains: ['<strong>Metric</strong>'] });

		await pointerToolbar(page, 'Undo');
		const afterUndo = await getData(page);
		expect(afterUndo).toContain('Metric');
		expect(afterUndo).not.toContain('<strong>Metric</strong>');
		expect(afterUndo).toContain('red highlight');
		expect(afterUndo.length).toBeGreaterThanOrEqual(before.length - 32);
		await expectEditorHtmlIsParseable(page);
	});

	test('table caption panel does not trap later image or media insertions', async ({ page }) => {
		await bootEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectFirstTableCellRange(page, 0, 1);

		await pointerToolbar(page, 'Table caption');
		const captionPanel = page.locator('.ck-table-caption-dialog__panel:not([hidden])');
		await expect(captionPanel).toBeVisible();
		await captionPanel.locator('input[aria-label="Table caption text"]').fill('Manual Cap');
		await clickPointerCenter(page, captionPanel.locator('button[aria-label="Apply table caption"]'));
		await expect(editable(page).locator('table caption')).toHaveText('Manual Cap');

		await clickPointerCenter(
			page,
			page.locator('.ck-image-insert-url-dialog > button[aria-label="Insert image"]').first(),
		);
		const imagePanel = page.locator('.ck-image-insert-url-dialog__panel:not([hidden])');
		await expect(imagePanel).toBeVisible();
		await imagePanel.locator('input[aria-label="Image URL"]').fill(PNG);
		await imagePanel.locator('input[aria-label="Image alt text"]').fill('Manual image');
		await clickPointerCenter(page, imagePanel.locator('button[aria-label="Insert image from URL"]'));

		await pointerToolbar(page, 'Media embed');
		const mediaPanel = page.locator('.ck-media-embed-dialog__panel:not([hidden])');
		await expect(mediaPanel).toBeVisible();
		await mediaPanel.locator('input[aria-label="Media URL"]').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
		await clickPointerCenter(page, mediaPanel.locator('button[aria-label="Insert media embed"]'));

		await expect(editable(page).locator('table caption figure.image')).toHaveCount(0);
		await expect(editable(page).locator('table caption .media-embed')).toHaveCount(0);
		await expect(editable(page).locator('figure.image img[alt="Manual image"]')).toHaveCount(1);
		await expect(editable(page).locator('.media-embed iframe')).toHaveCount(1);

		const data = await getData(page);
		expect(data).toContain('<caption>Manual Cap</caption>');
		expect(data).toContain('<figure class="image"><img');
		expect(data).toContain('youtube.com/embed/dQw4w9WgXcQ');
		const tableEnd = data.indexOf('</table>');
		const imageIndex = data.indexOf('<figure class="image">');
		const mediaIndex = data.indexOf('media-embed');
		expect(imageIndex).toBeGreaterThan(tableEnd);
		expect(mediaIndex).toBeGreaterThan(tableEnd);
		expect(mediaIndex, data).toBeGreaterThan(imageIndex);
		await expectEditorHtmlIsParseable(page);
	});

	test('toolbar-created layout table keeps later image before later media', async ({ page }) => {
		await bootEditor(page);
		await setData(page, '<p>Hello world.</p>');
		await setSelectionInBlock(page, 0, 'end');

		await pointerToolbar(page, 'Insert 2×2 table');
		await pointerToolbar(page, 'Layout table');
		await pointerToolbar(page, 'Table caption');
		const captionPanel = page.locator('.ck-table-caption-dialog__panel:not([hidden])');
		await expect(captionPanel).toBeVisible();
		await captionPanel.locator('input[aria-label="Table caption text"]').fill('Manual Cap');
		await clickPointerCenter(page, captionPanel.locator('button[aria-label="Apply table caption"]'));

		await clickPointerCenter(
			page,
			page.locator('.ck-image-insert-url-dialog > button[aria-label="Insert image"]').first(),
		);
		const imagePanel = page.locator('.ck-image-insert-url-dialog__panel:not([hidden])');
		await expect(imagePanel).toBeVisible();
		await imagePanel.locator('input[aria-label="Image URL"]').fill(PNG);
		await imagePanel.locator('input[aria-label="Image alt text"]').fill('Manual image');
		await clickPointerCenter(page, imagePanel.locator('button[aria-label="Insert image from URL"]'));

		await pointerToolbar(page, 'Media embed');
		const mediaPanel = page.locator('.ck-media-embed-dialog__panel:not([hidden])');
		await expect(mediaPanel).toBeVisible();
		await mediaPanel.locator('input[aria-label="Media URL"]').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
		await clickPointerCenter(page, mediaPanel.locator('button[aria-label="Insert media embed"]'));

		await expect(editable(page).locator('table caption figure.image')).toHaveCount(0);
		await expect(editable(page).locator('table caption .media-embed')).toHaveCount(0);
		await expect(editable(page).locator('figure.image img[alt="Manual image"]')).toHaveCount(1);
		await expect(editable(page).locator('.media-embed iframe')).toHaveCount(1);

		const data = await getData(page);
		const tableEnd = data.indexOf('</table>');
		const imageIndex = data.indexOf('<figure class="image">');
		const mediaIndex = data.indexOf('media-embed');
		expect(data).toContain('editor-layout-table');
		expect(data).toContain('<caption>Manual Cap</caption>');
		expect(imageIndex, data).toBeGreaterThan(tableEnd);
		expect(mediaIndex, data).toBeGreaterThan(imageIndex);
		const domOrder = await editable(page).evaluate(root => {
			const children = [...root.children];
			return {
				tableIndex: children.findIndex(element => element.tagName === 'TABLE'),
				imageIndex: children.findIndex(element => element.matches('figure.image')),
				mediaIndex: children.findIndex(element => element.matches('.media-embed')),
			};
		});
		expect(domOrder.imageIndex, JSON.stringify(domOrder)).toBeGreaterThan(domOrder.tableIndex);
		expect(domOrder.mediaIndex, JSON.stringify(domOrder)).toBeGreaterThan(domOrder.imageIndex);
		await expectEditorHtmlIsParseable(page);
	});

	test('locator-click image then media keeps visual order after a toolbar table', async ({ page }) => {
		await bootEditor(page);
		await editable(page).click();
		await editable(page).press('End');

		await editorToolbar(page).locator('button[aria-label="Insert 2×2 table"]').click();
		await flushEditorCommands(page);
		await editorToolbar(page).locator('button[aria-label="Layout table"]').click();
		await flushEditorCommands(page);
		await editorToolbar(page).locator('button[aria-label="Table caption"]').click();
		const captionPanel = editorToolbar(page).locator('.ck-table-caption-dialog__panel:not([hidden])');
		await expect(captionPanel).toBeVisible();
		await captionPanel.locator('input[aria-label="Table caption text"]').fill('Manual Cap');
		await captionPanel.locator('button[aria-label="Apply table caption"]').click();
		await flushEditorCommands(page);

		await page.locator('.ck-image-insert-url-dialog > button[aria-label="Insert image"]').click();
		const imagePanel = page.locator('.ck-image-insert-url-dialog__panel:not([hidden])');
		await expect(imagePanel).toBeVisible();
		await imagePanel.locator('input[aria-label="Image URL"]').fill(PNG);
		await imagePanel.locator('input[aria-label="Image alt text"]').fill('Manual image');
		await imagePanel.locator('button[aria-label="Insert image from URL"]').click();
		await flushEditorCommands(page);

		await editorToolbar(page).locator('button[aria-label="Media embed"]').click();
		const mediaPanel = editorToolbar(page).locator('.ck-media-embed-dialog__panel:not([hidden])');
		await expect(mediaPanel).toBeVisible();
		await mediaPanel.locator('input[aria-label="Media URL"]').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
		await mediaPanel.locator('button[aria-label="Insert media embed"]').click();
		await flushEditorCommands(page);

		await expect(editable(page).locator('table caption figure.image')).toHaveCount(0);
		await expect(editable(page).locator('table caption .media-embed')).toHaveCount(0);
		await expect(editable(page).locator('figure.image img[alt="Manual image"]')).toHaveCount(1);
		await expect(editable(page).locator('.media-embed iframe')).toHaveCount(1);

		const domOrder = await editable(page).evaluate(root => {
			const children = [...root.children];
			return {
				tableIndex: children.findIndex(element => element.tagName === 'TABLE'),
				imageIndex: children.findIndex(element => element.matches('figure.image')),
				mediaIndex: children.findIndex(element => element.matches('.media-embed')),
				html: root.innerHTML,
			};
		});
		expect(domOrder.imageIndex, domOrder.html).toBeGreaterThan(domOrder.tableIndex);
		expect(domOrder.mediaIndex, domOrder.html).toBeGreaterThan(domOrder.imageIndex);
		const data = await getData(page);
		const imageIndex = data.indexOf('<figure class="image">');
		const mediaIndex = data.indexOf('media-embed');
		expect(mediaIndex, data).toBeGreaterThan(imageIndex);
		await expectEditorHtmlIsParseable(page);
	});

	test('image link, alt, style, resize, undo and redo compose after table content', async ({ page }) => {
		await bootEditor(page);
		await setData(
			page,
			`<p>Intro link target</p>` +
				`<table><caption>Sales</caption><tr><td><p>Q1</p></td><td><p>42</p></td></tr></table>` +
				`<figure class="image"><img src="${PNG}" style="width:120px" alt="draft"></figure>` +
				`<p>After image.</p>`,
		);

		await clickImageWidget(page, 'figure.image');
		await pointerToolbar(page, 'Image link');
		await fillImageLinkBalloon(page, 'https://example.com/report-chart');
		await clickToolbarDialogApply(page, 'Apply image link');
		await flushEditorCommands(page);

		await clickImageWidget(page, 'figure.image');
		await pointerToolbar(page, 'Image alt text');
		await fillImageAltDialog(page, 'Linked quarterly chart');
		await clickToolbarDialogApply(page, 'Apply image alt text');
		await flushEditorCommands(page);

		await clickImageWidget(page, 'figure.image');
		await selectToolbarOption(page, 'Image style', 'side');
		await flushEditorCommands(page);

		const beforeResize = await getData(page);
		expect(beforeResize).toContain('<caption>Sales</caption>');
		expect(beforeResize).toContain('<a href="https://example.com/report-chart">');
		expect(beforeResize).toContain('alt="Linked quarterly chart"');
		expect(beforeResize).toContain('image-style-side');
		expect(beforeResize).toContain('width:120px');

		await clickImageWidget(page, 'figure.image');
		await dragResizeHandle(page, 'se', 44);
		await flushEditorCommands(page);
		const afterResize = await getData(page);
		expect(afterResize).toContain('<caption>Sales</caption>');
		expect(afterResize).toContain('<a href="https://example.com/report-chart">');
		expect(afterResize).toContain('alt="Linked quarterly chart"');
		expect(afterResize).toContain('image-style-side');
		expect(afterResize).toMatch(/width:\d+px/);
		expect(afterResize).not.toContain('width:120px');

		await pointerToolbar(page, 'Undo');
		const afterUndo = await getData(page);
		expect(afterUndo).toContain('<caption>Sales</caption>');
		expect(afterUndo).toContain('<a href="https://example.com/report-chart">');
		expect(afterUndo).toContain('alt="Linked quarterly chart"');
		expect(afterUndo).toContain('image-style-side');
		expect(afterUndo).toContain('width:120px');

		await pointerToolbar(page, 'Redo');
		const afterRedo = await getData(page);
		expect(afterRedo).toBe(afterResize);
		await expect(editable(page).locator('table figure.image')).toHaveCount(0);
		await expect(
			editable(page).locator(
				'figure.image.image-style-side a[href="https://example.com/report-chart"] img[alt="Linked quarterly chart"]',
			),
		).toHaveCount(1);
		await expectEditorHtmlIsParseable(page);
	});

	test('source editing round-trip preserves mixed links, table and image structures', async ({ page }) => {
		await bootEditor(page);
		await setData(page, COMBINED_DOCUMENT);

		await pointerToolbar(page, 'Source editing');
		const source = page.locator('textarea[data-editor-clone-source-editing="true"]');
		await expect(source).toBeVisible();
		const sourceBefore = await source.inputValue();
		expect(sourceBefore).toContain('<table>');
		expect(sourceBefore).toContain('<figure class="image">');
		await source.fill(`${sourceBefore}<p><a href="#appendix">Source-added appendix link</a></p>`);

		await pointerToolbar(page, 'Source editing');
		await expect(source).toHaveCount(0);

		await expectEditorEffects(page, {
			dataContains: [
				'<h2>Quarterly report</h2>',
				'<strong>Summary</strong>',
				'<caption>Metrics</caption>',
				'<figure class="image">',
				'alt="chart probe"',
				'href="#appendix"',
				'Source-added appendix link',
			],
			domSelectors: [
				{ selector: 'h2' },
				{ selector: 'table caption' },
				{ selector: 'figure.image img[alt="chart probe"]' },
				{ selector: 'a[href="#appendix"]', count: 2 },
			],
		});
		await expectEditorHtmlIsParseable(page);
	});
});
