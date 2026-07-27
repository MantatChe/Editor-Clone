// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	expectEditorHtmlIsParseable,
	getData,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { executeEditor, readCommandPresence } from './helpers/editor-command.js';

const P16_DEMO = `${CLASSIC_DEMO}?probes=1`;

async function phase16State(page: import('@playwright/test').Page): Promise<{
	wordExports: Array<Record<string, unknown>>;
	pdfExports: Array<Record<string, unknown>>;
	wordImports: Array<Record<string, unknown>>;
}> {
	return page.evaluate(() => (window as Window & { __editorClonePhase16?: never }).__editorClonePhase16!);
}

test.describe('P16 phase smoke — import/export pipelines', () => {
	test('P16/S01/word-export-inline-styles - Word export inlines configured styles', async ({ page }) => {
		await waitForClassicEditor(page, P16_DEMO);
		await executeEditor(page, 'exportWord', {
			html: '<p class="phase16-lead">Styled export</p>',
			filename: 'styled',
		});
		const state = await phase16State(page);
		expect(state.wordExports[0]?.html).toContain('style="color: rgb(1, 2, 3); font-weight: 700;"');
	});

	test('P16/S02/pdf-export-layout - PDF export receives page metadata and current data', async ({ page }) => {
		await waitForClassicEditor(page, P16_DEMO);
		await setData(page, '<h2>PDF title</h2><p>PDF body</p>');
		await executeEditor(page, 'exportPdf', { filename: 'layout', pageSize: 'LETTER', header: 'H', footer: 'F' });
		const state = await phase16State(page);
		expect(state.pdfExports[0]).toMatchObject({
			filename: 'layout.pdf',
			pageSize: 'LETTER',
			header: 'H',
			footer: 'F',
		});
	});

	test('P16/S03/word-import - Word import applies returned semantic HTML', async ({ page }) => {
		await waitForClassicEditor(page, P16_DEMO);
		await page.evaluate(() => {
			const editor = (window as Window & { editor: { execute: (name: string, options?: unknown) => unknown } })
				.editor;
			return editor.execute('importWord', { file: new Uint8Array([80, 75, 3, 4]), filename: 'smoke.docx' });
		});
		await expect.poll(() => getData(page)).toBe('<h1>Imported title</h1><p>Imported body</p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('P16/S04/disable-inline-styles - inline style export can be disabled per call', async ({ page }) => {
		await waitForClassicEditor(page, P16_DEMO);
		await executeEditor(page, 'exportWord', { html: '<p class="phase16-lead">Plain</p>', inlineStyles: false });
		const state = await phase16State(page);
		expect(state.wordExports[0]?.html).toBe('<p class="phase16-lead">Plain</p>');
	});

	test('P16/S01-S04/export-import-command-presence - export/import commands stay registered together', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P16_DEMO);
		expect(await readCommandPresence(page, ['exportWord', 'exportPdf', 'importWord'])).toEqual({
			exportWord: true,
			exportPdf: true,
			importWord: true,
		});
	});
});
