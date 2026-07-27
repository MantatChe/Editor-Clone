// SPDX-License-Identifier: MIT
// Local issue-corpus replay probes generated from assistant_review_root_cause_clusters.

import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	waitForClassicEditor,
	setData,
	getData,
	pasteHtml,
	setSelectionInBlock,
	selectBlockRange,
} from './helpers/classic-editor.js';

const DEFAULT_OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../test-results/issue-corpus-replay');
const OUT_DIR = process.env.EDITOR_ISSUE_REPLAY_OUT_DIR ?? DEFAULT_OUT_DIR;

type ProbeResult = {
	row: number;
	issue: string;
	title: string;
	status: 'reproduced' | 'not_reproduced' | 'needs_manual_review';
	errors: string[];
	data?: string;
	extra?: Record<string, unknown>;
};

function safeName(s: string): string {
	return s.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 120);
}

function writeProbe(result: ProbeResult): void {
	mkdirSync(OUT_DIR, { recursive: true });
	writeFileSync(`${OUT_DIR}/row-${result.row}-${safeName(result.title)}.json`, JSON.stringify(result, null, 2));
}

async function withErrorCapture(page: Page, fn: () => Promise<Record<string, unknown> | void>): Promise<{ errors: string[]; extra: Record<string, unknown> }> {
	const errors: string[] = [];
	page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
	page.on('console', msg => {
		if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
	});
	const extra = (await fn()) ?? {};
	await page.waitForTimeout(100);
	return { errors, extra };
}

test.describe('issue corpus P0 local replay probes', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('row 6076 / reference-editor#1579: repeated rich paste should not crash renderer', async ({ page }) => {
		const { errors } = await withErrorCapture(page, async () => {
			await setData(page, '<ul><li>One</li><li>Two</li></ul><p>After</p>');
			await setSelectionInBlock(page, 0, 'end');
			const html = '<p><strong>Repeated</strong> paste</p><ul><li>A</li><li>B</li></ul><p><img src="data:image/png;base64,iVBORw0KGgo=" alt="x"></p>';
			for (let i = 0; i < 20; i++) await pasteHtml(page, html);
		});
		const data = await getData(page);
		const status = errors.some(e => /parentNode|undefined|TypeError|error/i.test(e)) ? 'reproduced' : 'not_reproduced';
		writeProbe({ row: 6076, issue: 'reference-editor/reference-editor#1579', title: 'repeated-rich-paste-renderer-crash', status, errors, data });
		expect(errors, errors.join('\n')).toEqual([]);
	});

	test('row 6564 / reference-editor#3274: empty table row input should not crash', async ({ page }) => {
		const { errors } = await withErrorCapture(page, async () => {
			await setData(page, '<table><tr></tr><tr><td><p>ok</p></td></tr></table>');
		});
		const data = await getData(page);
		const status = errors.some(e => /downcast|conversion|error|exception/i.test(e)) ? 'reproduced' : 'not_reproduced';
		writeProbe({ row: 6564, issue: 'reference-editor/reference-editor#3274', title: 'empty-tr-downcast-crash', status, errors, data });
		expect(errors, errors.join('\n')).toEqual([]);
	});

	test('row 6135 / reference-editor#1620: table-cell text-align survives setData/getData round trip', async ({ page }) => {
		const { errors } = await withErrorCapture(page, async () => {
			await setData(page, '<table><tr><td style="text-align:center"><p>Centered</p></td></tr></table>');
		});
		const first = await getData(page);
		await setData(page, first);
		const second = await getData(page);
		const hasAlignment = /text-align\s*:\s*center|align\s*=\s*["']center/i.test(second);
		const status = errors.length > 0 ? 'reproduced' : hasAlignment ? 'not_reproduced' : 'reproduced';
		writeProbe({
			row: 6135,
			issue: 'reference-editor/reference-editor#1620',
			title: 'table-cell-alignment-roundtrip',
			status,
			errors,
			data: second,
			extra: { first, second, hasAlignment },
		});
		expect(errors, errors.join('\n')).toEqual([]);
		expect(hasAlignment, `roundtrip lost table-cell alignment; first=${first}; second=${second}`).toBe(true);
	});

	test('row 3736 / reference-editor#2665: block paste into list item is product-supported multiblock list behavior', async ({ page }) => {
		const { errors } = await withErrorCapture(page, async () => {
			await setData(page, '<ul><li>Item</li></ul>');
			await selectBlockRange(page, 0, 0, 4);
			await pasteHtml(page, '<h2>HEADING-IN-LIST</h2>');
		});
		const data = await getData(page);
		const schemaAllowsBlocks = await page.evaluate(() => {
			const editor = (window as Window & { editor: { model: { schema: { checkChild: (parent: string, child: string) => boolean } } } }).editor;
			return editor.model.schema.checkChild('listItem', 'heading2');
		});
		const hasHeadingInsideListItem = /<li[^>]*>\\s*<h2[\\s>]/i.test(data) || /<li[^>]*>.*<h2[\\s>]/is.test(data);
		const status = hasHeadingInsideListItem ? 'not_reproduced' : 'needs_manual_review';
		writeProbe({ row: 3736, issue: 'reference-editor/reference-editor#2665', title: 'schema-disallowed-block-paste-list-item', status, errors, data, extra: { schemaAllowsBlocks } });
		expect(errors, errors.join('\n')).toEqual([]);
		expect(hasHeadingInsideListItem, `multiblock list support unexpectedly changed: ${data}`).toBe(true);
	});
});
