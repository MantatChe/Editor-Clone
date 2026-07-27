// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	expectEditorHtmlIsParseable,
	getData,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';

const P19_DEMO = `${CLASSIC_DEMO}?probes=1`;

test.describe('P19 phase smoke — technical writing and rich embeds', () => {
	test('P19/S01-S02/code-block-language - code block language writes semantic data and highlight ranges', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P19_DEMO);
		await setData(page, '<pre>const answer = 42;</pre>');
		await page.locator('select[aria-label="Code block language"]').selectOption('javascript');
		await expect(page.locator('pre[data-language="javascript"]')).toHaveCount(1);
		await expect.poll(() => getData(page)).toContain('class="language-javascript"');
	});

	test('P19/S03/code-block-metadata - title and line-number metadata round-trip outside copied code text', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P19_DEMO);
		await setData(page, '<pre><code class="language-javascript">const x = 1;</code></pre>');
		await setSelectionInBlock(page, 0, 'end');
		await executeEditor(page, 'codeBlockMetadata', { title: 'Runtime setup', lineNumbers: true });
		await expect(page.locator('.editor-code-block-metadata__title')).toContainText('Runtime setup');
		await expect.poll(() => getData(page)).toContain('data-code-title="Runtime setup"');
	});

	test('P19/S04/math-command - math command creates inline and block previews', async ({ page }) => {
		await waitForClassicEditor(page, P19_DEMO);
		await setData(page, '<p>Area </p>');
		await setSelectionInBlock(page, 0, 'end');
		await executeEditor(page, 'math', { source: '\\pi r^2', display: 'inline' });
		await executeEditor(page, 'math', { source: '\\frac{1}{2}', display: 'block' });
		await expect(page.locator('[data-editor-clone-math="inline"] .katex')).toHaveCount(1);
		await expect(page.locator('[data-editor-clone-math="block"] .katex')).toHaveCount(1);
		await expectEditorHtmlIsParseable(page);
	});

	test('P19/S05/diagram-command - diagram command inserts safe fallback preview/source panes', async ({ page }) => {
		await waitForClassicEditor(page, P19_DEMO);
		await setData(page, '<p>Diagram target</p>');
		await setSelectionInBlock(page, 0, 'end');
		await executeEditor(page, 'diagram', { language: 'mermaid', source: 'graph TD; A-->B;' });
		await expect(editableLocator(page, '[data-editor-clone-diagram="true"]')).toHaveCount(1);
		await expect.poll(() => getData(page)).toContain('data-diagram-language="mermaid"');
	});

	test('P19/S06-S07/audio-and-rich-card - media-rich commands serialize semantic fallbacks', async ({ page }) => {
		await waitForClassicEditor(page, P19_DEMO);
		await executeEditor(page, 'insertAudioEmbed', {
			src: 'https://example.test/audio.mp3',
			mimeType: 'audio/mpeg',
			title: 'Intro',
		});
		await executeEditor(page, 'insertRichEmbedCard', {
			url: 'https://example.test/card',
			title: 'Card',
			description: 'Summary',
		});
		const data = await getData(page);
		expect(data).toContain('<audio');
		expect(data).toContain('https://example.test/card');
		await expectEditorHtmlIsParseable(page);
	});
});

function editableLocator(page: import('@playwright/test').Page, selector: string) {
	return page.locator('[data-editor-clone-editable="true"]').locator(selector);
}
