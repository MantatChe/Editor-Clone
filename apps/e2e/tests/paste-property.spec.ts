// SPDX-License-Identifier: MIT
// Paste property fuzz — Oracle A+B+C (no tag-name regex assertions).

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	pasteHtml,
	editable,
} from './helpers/classic-editor.js';
import {
	assertModelInvariants,
	assertSemanticPastePreserves,
} from './helpers/oracles.js';

function pick<T>(a: T[]): T {
	return a[Math.floor(Math.random() * a.length)]!;
}

function randInt(a: number, b: number): number {
	return Math.floor(Math.random() * (b - a + 1)) + a;
}

/** Build a random but valid mini-document tree as HTML (structure, not tags-as-oracle). */
function randomDocument(seed: number): string {
	const rng = () => {
		seed = (seed * 1103515245 + 12345) & 0x7fffffff;
		return seed / 0x7fffffff;
	};
	const words = ['Hello', '你好', 'Test', 'Paste', 'WYSIWYG', 'Editor', '内容', '链接'];
	const pickWord = () => words[Math.floor(rng() * words.length)]!;

	const parts: string[] = [];
	const blockCount = randInt(1, 5);
	for (let i = 0; i < blockCount; i++) {
		const kind = Math.floor(rng() * 5);
		const w1 = pickWord();
		const w2 = pickWord();
		if (kind === 0) parts.push(`<p>${w1} ${w2}</p>`);
		else if (kind === 1) parts.push(`<h${randInt(1, 3)}>${w1}</h${randInt(1, 3)}>`);
		else if (kind === 2) parts.push(`<ul><li>${w1}</li><li>${w2}</li></ul>`);
		else if (kind === 3)
			parts.push(`<p><a href="https://example.com/${i}">${w1}</a> ${w2}</p>`);
		else parts.push(`<table><tr><td>${w1}</td><td>${w2}</td></tr></table>`);
	}
	return parts.join('');
}

const REAL_SNIPPETS: readonly string[] = [
	'<p class="MsoNormal"><b>Important</b> update from Word.</p>',
	'<meta charset="utf-8"><b id="docs-internal-guid-abc"><span style="font-weight:700">Docs Title</span></b>',
	'<div class="g"><a href="https://reference-editor.com/"><h3>Reference Editor</h3></a><span>Rich text editor</span></div>',
	'<div data-block-id="x"><div><h2>Sprint</h2><ul><li><div>Task A</div></li></ul></div></div>',
	'<article><h1>README</h1><pre><code>npm install pkg</code></pre><ul><li>Feature</li></ul></article>',
];

test.describe('Paste property fuzz: semantic oracles', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('200 rounds: random HTML paste preserves semantic content (Oracle B)', async ({ page }) => {
		test.setTimeout(180_000);
		for (let i = 0; i < 200; i++) {
			const html = randomDocument(i + 1);
			await setData(page, '<p>&nbsp;</p>');
			await editable(page).click();
			await pasteHtml(page, html);
			const output = await getData(page);
			await assertSemanticPastePreserves(page, html, output);
			await assertModelInvariants(page);
		}
	});

	test('100 rounds: real-world clipboard HTML snippets (Oracle B+C)', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 100; i++) {
			const html = pick([...REAL_SNIPPETS]);
			await setData(page, '<p>&nbsp;</p>');
			await editable(page).click();
			await pasteHtml(page, html);
			const output = await getData(page);
			await assertSemanticPastePreserves(page, html, output);
			await assertModelInvariants(page);
		}
	});

	test('50 rounds: paste then semantic round-trip stable (Oracle A)', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 50; i++) {
			const html = pick([...REAL_SNIPPETS, randomDocument(i + 100)]);
			await setData(page, '<p>&nbsp;</p>');
			await editable(page).click();
			await pasteHtml(page, html);
			const afterPaste = await getData(page);
			await setData(page, afterPaste);
			const roundTripped = await getData(page);
			// Semantic idempotence: second getData/setData cycle must not lose content.
			await assertSemanticPastePreserves(page, afterPaste, roundTripped);
			await setData(page, roundTripped);
			const thirdPass = await getData(page);
			await assertSemanticPastePreserves(page, roundTripped, thirdPass);
		}
	});

	test('Notion-shaped paste: no crash + semantic tokens preserved', async ({ page }) => {
		const notion = REAL_SNIPPETS[3]!;
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, notion);
		const output = await getData(page);
		await assertSemanticPastePreserves(page, notion, output);
		await assertModelInvariants(page);
		const hasTokens = await page.evaluate(out => {
			const wrapper = document.createElement('div');
			wrapper.innerHTML = out;
			const text = wrapper.textContent ?? '';
			return text.includes('Sprint') && text.includes('Task');
		}, output);
		expect(hasTokens).toBe(true);
	});
});
