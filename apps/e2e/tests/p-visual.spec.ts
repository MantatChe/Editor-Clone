// SPDX-License-Identifier: MIT

import { test, expect, type Page } from '@playwright/test';
import {
	editable,
	EDITABLE_SELECTOR,
	clickImageWidget,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAWElEQVR42u3PQQ0AIBDAMMC/58MCP7KkVbDXdrszp04C+DPgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHg+SUwATzNImtWAAAAAElFTkSuQmCC';

async function stabilizeEditor(page: Page): Promise<void> {
	await page.addStyleTag({
		content: `
			${EDITABLE_SELECTOR} { caret-color: transparent !important; }
			${EDITABLE_SELECTOR}, ${EDITABLE_SELECTOR} * { animation: none !important; transition: none !important; }
			.ck-toolbar,
			.ck-floating-toolbar,
			.ck-contextual-toolbar,
			.ck-block-toolbar,
			.ck-balloon-panel {
				visibility: hidden !important;
				pointer-events: none !important;
			}
		`,
	});
	await page.evaluate(() => {
		const active = document.activeElement;
		if (active instanceof HTMLElement) active.blur();
	});
}

async function expectEditableScreenshot(page: Page, name: string): Promise<void> {
	await stabilizeEditor(page);
	await expect(editable(page)).toHaveScreenshot(name, {
		animations: 'disabled',
		caret: 'hide',
		maxDiffPixelRatio: 0.02,
	});
}

test.describe('visual regression smoke gate', () => {
	test.use({ viewport: { width: 900, height: 640 } });

	test('P1 inline marks remain visually aligned', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<p><strong>Bold</strong> <em>Italic</em> <u>Underline</u> <s>Strike</s> H<sub>2</sub>O x<sup>2</sup> <code>code</code> <span style="font-family: Georgia, serif; color: #ff0000; background-color: #fff59d">red</span></p>',
		);
		await expectEditableScreenshot(page, 'p1-inline-composition.png');
	});

	test('P2 block styles keep geometry', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<h2>Phase heading</h2><blockquote><p>Quoted paragraph.</p></blockquote><pre class="language-javascript">const answer = 42;</pre><hr><p style="text-align:right;margin-left:40px;line-height:1.5" class="editor-style-lead">Right aligned lead paragraph.</p>',
		);
		await expect(page.locator('.editor-code-block-metadata__copy-button')).toHaveText('Copy');
		await expectEditableScreenshot(page, 'p2-block-composition.png');
	});

	test('P3 list markers and todos keep spacing', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<ul><li>Bullet one</li><li>Bullet two</li></ul><ol type="A" start="3" reversed><li>Alpha</li><li>Beta</li></ol><ul class="todo-list"><li class="todo-list__item todo-list__item_checked"><label><input type="checkbox" checked>Done item</label></li><li class="todo-list__item"><label><input type="checkbox">Open item</label></li></ul>',
		);
		await expectEditableScreenshot(page, 'p3-list-composition.png');
	});

	test('P4 links and bookmarks keep visible anchors stable', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<p><a id="intro"></a><a href="#intro">Jump to intro</a> and <a href="https://example.com" target="_blank" rel="noopener noreferrer">external link</a>.</p>',
		);
		await expectEditableScreenshot(page, 'p4-link-bookmark-composition.png');
	});

	test('P5 table geometry stays stable', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<table style="width:100%;margin-left:auto;margin-right:auto" class="editor-layout-table editor-table-plain-output" role="presentation" aria-label="Plain output table"><caption>Quarterly plan</caption><tr><th style="width:80px;background-color:#ffeeaa" scope="col"><p>A</p></th><td style="width:120px"><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await expectEditableScreenshot(page, 'p5-table-composition.png');
	});

	test('P6 image widget shell stays stable', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			`<p>Before image</p><figure class="image"><img src="${PNG}" alt="visual probe"></figure><p>After image</p>`,
		);
		await expectEditableScreenshot(page, 'p6-image-composition.png');
	});

	test('P6 resize handles stay stable when image is selected', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" style="width:140px" alt="resize probe"></figure>`);
		await clickImageWidget(page, 'figure.image');
		await expectEditableScreenshot(page, 'p6-resize-mode-handles.png');
	});
});
