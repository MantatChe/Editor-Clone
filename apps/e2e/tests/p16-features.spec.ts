// SPDX-License-Identifier: MIT

import { expect, type Page, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	expectEditorHtmlIsParseable,
	getData,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

const P16_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P16_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);
const P16_DEMO = `${CLASSIC_DEMO}?probes=1`;

interface P16State {
	readonly wordExports: Array<Record<string, unknown>>;
	readonly pdfExports: Array<Record<string, unknown>>;
	readonly wordImports: Array<Record<string, unknown>>;
}

interface P16BrowserProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
}

async function bootPhase16Editor(page: Page): Promise<void> {
	await waitForClassicEditor(page, P16_DEMO);
}

async function executeEditor<T>(page: Page, command: string, payload?: unknown): Promise<T> {
	return page.evaluate(
		([name, options]) => {
			const editor = (
				window as unknown as Window & { editor: { execute: (command: string, value?: unknown) => unknown } }
			).editor;
			return editor.execute(name as string, options);
		},
		[command, payload],
	) as Promise<T>;
}

async function executeImportWord<T>(page: Page, options: Record<string, unknown> = {}): Promise<T> {
	return page.evaluate(commandOptions => {
		const editor = (
			window as unknown as Window & { editor: { execute: (command: string, value?: unknown) => unknown } }
		).editor;
		return editor.execute('importWord', {
			...commandOptions,
			file: new Uint8Array([80, 75, 3, 4, 1, 2]),
			filename: 'browser.docx',
		});
	}, options) as Promise<T>;
}

async function phase16State(page: Page): Promise<P16State> {
	return page.evaluate(() => (window as unknown as Window & { __editorClonePhase16?: P16State }).__editorClonePhase16!);
}

export const P16_BROWSER_MATRIX: readonly P16BrowserProbe[] = [
	{
		id: 'word-export-inline-styles',
		phase: 'P16',
		slice: 'S01+S04',
		title: 'Word export command inlines configured stylesheets before client export',
		run: async page => {
			const result = await executeEditor<Record<string, unknown>>(page, 'exportWord', {
				html: '<p class="phase16-lead">Styled export</p>',
				filename: 'styled-export',
			});
			const state = await phase16State(page);

			expect(result).toMatchObject({ filename: 'styled-export.docx' });
			expect(state.wordExports).toHaveLength(1);
			expect(state.wordExports[0]?.html).toBe(
				'<p class="phase16-lead" style="color: rgb(1, 2, 3); font-weight: 700;">Styled export</p>',
			);
			expect(state.wordExports[0]?.title).toBe('Playground document');
		},
	},
	{
		id: 'word-export-disable-inline-styles',
		phase: 'P16',
		slice: 'S04',
		title: 'per-export options can disable inline style transformation',
		run: async page => {
			await executeEditor(page, 'exportWord', {
				html: '<p class="phase16-lead">Plain export</p>',
				filename: 'plain-export',
				inlineStyles: false,
			});
			const state = await phase16State(page);

			expect(state.wordExports[0]?.html).toBe('<p class="phase16-lead">Plain export</p>');
			expect(state.wordExports[0]?.filename).toBe('plain-export.docx');
		},
	},
	{
		id: 'pdf-export-layout-options',
		phase: 'P16',
		slice: 'S02',
		title: 'PDF export command sends layout metadata and current editor data to the client',
		run: async page => {
			await setData(page, '<h2>PDF title</h2><p>PDF body</p>');
			const result = await executeEditor<Record<string, unknown>>(page, 'exportPdf', {
				filename: 'layout-export',
				pageSize: 'LETTER',
				margins: { top: 36, right: 48, bottom: 36, left: 48 },
				header: 'Header',
				footer: 'Footer',
			});
			const state = await phase16State(page);

			expect(result).toMatchObject({ filename: 'layout-export.pdf' });
			expect(state.pdfExports[0]).toMatchObject({
				filename: 'layout-export.pdf',
				pageSize: 'LETTER',
				header: 'Header',
				footer: 'Footer',
			});
			expect(state.pdfExports[0]?.html).toBe('<h2>PDF title</h2><p>PDF body</p>');
		},
	},
	{
		id: 'word-import-applies-semantic-html',
		phase: 'P16',
		slice: 'S03',
		title: 'Word import command sends binary source/options and applies returned semantic HTML',
		run: async page => {
			const result = await executeImportWord<Record<string, unknown>>(page, { includeDefaultStyleMap: false });
			const state = await phase16State(page);

			expect(result).toMatchObject({ filename: 'browser.docx', mimeType: 'text/html' });
			expect(state.wordImports[0]).toMatchObject({
				filename: 'browser.docx',
				includeDefaultStyleMap: false,
				styleMap: ['p[style-name=Title] => h1:fresh'],
				ignoreEmptyParagraphs: true,
			});
			await expect.poll(() => getData(page)).toBe('<h1>Imported title</h1><p>Imported body</p>');
		},
	},
];

test.describe(`P16 browser feature matrix (${P16_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P16_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P16_FEATURE_ROUNDS);
		for (const probe of P16_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await bootPhase16Editor(page);
				await probe.run(page);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});
