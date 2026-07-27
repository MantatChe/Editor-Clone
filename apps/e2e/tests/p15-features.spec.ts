// SPDX-License-Identifier: MIT

import { expect, type Page, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

const P15_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P15_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);

interface P15BrowserProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly url: string;
	readonly before?: (page: Page) => Promise<void>;
	readonly run: (page: Page) => Promise<void>;
}

function demoUrl(search: string): string {
	return `${CLASSIC_DEMO}?probes=1&${search}`;
}

async function bootPhase15Editor(page: Page, url: string): Promise<void> {
	await waitForClassicEditor(page, url);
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

async function executeWithBrowserFile<T>(
	page: Page,
	command: string,
	file: { readonly name: string; readonly type: string; readonly contents: string },
	options: Record<string, unknown> = {},
): Promise<T> {
	return page.evaluate(
		({
			name,
			fileInit,
			commandOptions,
		}: {
			readonly name: string;
			readonly fileInit: { readonly name: string; readonly type: string; readonly contents: string };
			readonly commandOptions: Record<string, unknown>;
		}) => {
			const editor = (
				window as unknown as Window & { editor: { execute: (command: string, value?: unknown) => unknown } }
			).editor;
			const file = new File([fileInit.contents], fileInit.name, { type: fileInit.type });
			return editor.execute(name, { ...commandOptions, file });
		},
		{ name: command, fileInit: file, commandOptions: options },
	) as Promise<T>;
}

async function phase15State<T>(page: Page): Promise<T> {
	return page.evaluate(() => (window as unknown as Window & { __editorClonePhase15?: unknown }).__editorClonePhase15 as T);
}

export const P15_BROWSER_MATRIX: readonly P15BrowserProbe[] = [
	{
		id: 'base64-upload-real-file',
		phase: 'P15',
		slice: 'S01',
		title: 'base64 upload adapter reads a browser File, infers alt text, and inserts data URL HTML',
		url: demoUrl('p15Base64Upload=1'),
		run: async page => {
			const result = await executeWithBrowserFile<{ src: string; alt: string }>(page, 'uploadImage', {
				name: 'hero-shot.png',
				type: 'image/png',
				contents: 'browser-png',
			});

			expect(result.src).toMatch(/^data:image\/png;base64,/u);
			expect(result.alt).toBe('hero shot');
			await expect.poll(() => getData(page)).toContain('alt="hero shot"');
			expect(await getData(page)).toContain('data:image/png;base64,');
		},
	},
	{
		id: 'simple-upload-multipart',
		phase: 'P15',
		slice: 'S02',
		title: 'simple upload adapter posts multipart data and inserts returned responsive URL',
		url: demoUrl('p15SimpleUpload=1'),
		before: async page => {
			await page.route('**/_editor-clone-e2e/simple-upload', async route => {
				await route.fulfill({
					status: 201,
					contentType: 'application/json',
					body: JSON.stringify({ default: '/uploads/simple.png', '800': '/uploads/simple-800.png' }),
				});
			});
		},
		run: async page => {
			await setData(page, '<p></p>');
			const requests: Array<{ readonly contentType?: string; readonly postData?: string | null }> = [];
			page.on('request', request => {
				if (request.url().includes('/_editor-clone-e2e/simple-upload')) {
					requests.push({
						contentType: request.headers()['content-type'],
						postData: request.postData(),
					});
				}
			});

			const result = await executeWithBrowserFile<{ src: string; urls: Record<string, string> }>(
				page,
				'uploadImage',
				{ name: 'simple.png', type: 'image/png', contents: 'simple-png' },
				{ alt: 'Simple alt' },
			);

			expect(result.src).toBe('/uploads/simple.png');
			expect(result.urls['800']).toBe('/uploads/simple-800.png');
			expect(requests).toHaveLength(1);
			expect(requests[0]?.contentType).toContain('multipart/form-data');
			expect(requests[0]?.postData).toContain('name="source"');
			expect(requests[0]?.postData).toContain('playground');
			await expect
				.poll(() => getData(page))
				.toBe('<figure class="image"><img src="/uploads/simple.png" alt="Simple alt"></figure><p></p>');
		},
	},
	{
		id: 'uploadcare-like-provider-and-picker',
		phase: 'P15',
		slice: 'S04',
		title: 'provider-style adapter uploads through callbacks and inserts picker-selected responsive images',
		url: demoUrl('p15Uploadcare=1'),
		run: async page => {
			const upload = await executeWithBrowserFile<{ src: string; srcset: string; sizes: string }>(
				page,
				'uploadImage',
				{ name: 'provider.png', type: 'image/png', contents: 'provider-png' },
				{ alt: 'Provider alt' },
			);

			expect(upload.src).toBe('https://cdn.example.test/files/uploadcare-browser/');
			expect(upload.srcset).toContain('w=320&fm=webp 320w');
			expect(upload.sizes).toBe('(max-width: 960px) 100vw, 960px');
			await executeEditor(page, 'openUploadcareLikePicker', { alt: 'Picked alt' });
			await flushEditorCommands(page);

			const state = await phase15State<{ uploadcareUploads: unknown[]; pickerOpened: number }>(page);
			expect(state.uploadcareUploads).toEqual([
				expect.objectContaining({ filename: 'provider.png', mimeType: 'image/png' }),
			]);
			expect(state.pickerOpened).toBe(1);
			const data = await getData(page);
			expect(data).toContain('https://cdn.example.test/files/uploadcare-browser/');
			expect(data).toContain('https://cdn.example.test/files/picked-browser/');
			expect(data).toContain('alt="Picked alt"');
		},
	},
	{
		id: 'asset-manager-search-insert-upload',
		phase: 'P15',
		slice: 'S03',
		title: 'asset manager searches categories, inserts responsive assets, and uploads via browser file input',
		url: demoUrl('p15Panels=1'),
		run: async page => {
			const panel = page.locator('#editor-clone-asset-manager-panel .ck-asset-manager');
			await expect(panel).toHaveCount(1);
			await expect(panel.locator('select[aria-label="Asset category"]')).toContainText('hero (1)');

			await panel.locator('input[aria-label="Search assets"]').fill('Logo');
			await expect(panel.locator('button[data-asset-id="logo"]')).toBeVisible();
			await expect(panel.locator('button[data-asset-id="hero"]')).toHaveCount(0);
			await panel.locator('button[data-asset-id="logo"]').click();
			await expect.poll(() => getData(page)).toContain('src="https://example.test/assets/logo.png"');
			expect(await getData(page)).toContain('srcset="https://example.test/assets/logo-320.png 320w"');

			await panel.locator('input[aria-label="Upload asset"]').setInputFiles({
				name: 'gallery.png',
				mimeType: 'image/png',
				buffer: Buffer.from('gallery-png'),
			});
			await expect.poll(() => getData(page)).toContain('blob:editor-clone-asset-');
			await expect(panel.locator('button[aria-label="Insert gallery.png"]')).toBeVisible();
		},
	},
];

test.describe(`P15 browser feature matrix (${P15_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P15_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P15_FEATURE_ROUNDS);
		for (const probe of P15_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await probe.before?.(page);
				await bootPhase15Editor(page, probe.url);
				await probe.run(page);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});
