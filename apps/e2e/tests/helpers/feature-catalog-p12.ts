// SPDX-License-Identifier: MIT

import { expect, type Page } from '@playwright/test';
import { editable, flushEditorCommands, getData, selectBlockRange, setSelectionInBlock } from './classic-editor.js';
import { clickPointerCenter, setData, type EditorEffectExpectation } from './toolbar-pointer.js';

export const P12_FEATURE_ROUNDS = Number(process.env.P12_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10);

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAWElEQVR42u3PQQ0AIBDAMMC/58MCP7KkVbDXdrszp04C+DPgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHg+SUwATzNImtWAAAAAElFTkSuQmCC';

export interface P12FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

async function readDocumentTitle(page: Page): Promise<string | null> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: { plugins: { get: (name: string) => { title: string | null } } };
			}
		).editor;
		return editor.plugins.get('DocumentTitleEditing').title;
	});
}

async function readEmailHtml(page: Page): Promise<string> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: { plugins: { get: (name: string) => { getEmailHtml: () => string } } };
			}
		).editor;
		return editor.plugins.get('EmailHelperEditing').getEmailHtml();
	});
}
async function readWordCountStats(page: Page): Promise<{ words: number; characters: number }> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: { plugins: { get: (name: string) => { words: number; characters: number } } };
			}
		).editor;
		const wordCount = editor.plugins.get('WordCount');
		return { words: wordCount.words, characters: wordCount.characters };
	});
}

export const P12_FEATURE_MATRIX: readonly P12FeatureProbe[] = [
	{
		id: 'text-part-language-dropdown-ltr',
		phase: 'P12',
		slice: 'S01',
		title: 'Text part language dropdown writes lang and ltr dir on selected text',
		run: async page => {
			await setData(page, '<p>Hello bonjour</p>');
			await selectBlockRange(page, 0, 6, 13);
			await page.locator('select[aria-label="Text language"]').selectOption('fr');
			await expect(page.locator('[data-editor-clone-editable="true"] span[lang="fr"][dir="ltr"]')).toHaveText(
				'bonjour',
			);
		},
		expect: {
			dataContains: ['<span lang="fr" dir="ltr">bonjour</span>'],
			domSelectors: [{ selector: 'span[lang="fr"][dir="ltr"]', count: 1 }],
		},
	},
	{
		id: 'text-part-language-command-rtl',
		phase: 'P12',
		slice: 'S01',
		title: 'Text part language command infers rtl dir for RTL language tags',
		run: async page => {
			await setData(page, '<p>Arabic text</p>');
			await selectBlockRange(page, 0, 0, 6);
			await page.evaluate(() => {
				const editor = (
					window as Window & {
						editor: {
							execute: (command: string, payload: unknown) => void;
							editing: { forceRender: () => void };
						};
					}
				).editor;
				editor.execute('textPartLanguage', { language: 'ar' });
				editor.editing.forceRender();
			});
		},
		expect: {
			dataContains: ['<span lang="ar" dir="rtl">Arabic</span>'],
			domSelectors: [{ selector: 'span[lang="ar"][dir="rtl"]', count: 1 }],
		},
	},
	{
		id: 'text-part-language-roundtrip-clear',
		phase: 'P12',
		slice: 'S01',
		title: 'Text part language round-trips imported spans and clears via Default language',
		run: async page => {
			await setData(page, '<p><span lang="he" dir="rtl">shalom</span></p>');
			await setSelectionInBlock(page, 0, 'end');
			await page.locator('select[aria-label="Text language"]').selectOption('he');
			await selectBlockRange(page, 0, 0, 6);
			await page.locator('select[aria-label="Text language"]').selectOption('');
			await expect.poll(() => getData(page)).toBe('<p>shalom</p>');
		},
		expect: {
			dataContains: ['shalom'],
			dataExcludes: ['lang="he"', 'dir="rtl"'],
			domSelectors: [{ selector: 'span[lang]', count: 0 }],
		},
	},

	{
		id: 'word-count-toolbar-status',
		phase: 'P12',
		slice: 'S02',
		title: 'Word count toolbar status exposes Unicode-aware words and characters',
		run: async page => {
			await setData(page, '<p>Hello café 👩‍💻</p>');
			await expect(page.locator('.ck-word-count')).toHaveCount(1);
			await expect(page.locator('.ck-word-count')).toContainText('Words: 2');
			await expect(page.locator('.ck-word-count')).toContainText('Characters: 12');
			await expect.poll(() => readWordCountStats(page)).toEqual({ words: 2, characters: 12 });
		},
		expect: {
			dataContains: ['Hello café 👩‍💻'],
			domTextContains: ['Hello café 👩‍💻'],
		},
	},
	{
		id: 'word-count-live-update',
		phase: 'P12',
		slice: 'S02',
		title: 'Word count live status updates after model text changes',
		run: async page => {
			await setData(page, '<p>one</p>');
			await page.evaluate(() => {
				type Writer = {
					insertText: (text: string, parent: unknown, offset: number | 'end') => void;
				};
				const editor = (
					window as Window & {
						editor: {
							model: {
								change: (fn: (writer: Writer) => void) => void;
								getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
							};
							editing: { forceRender: () => void };
						};
					}
				).editor;
				editor.model.change(writer => {
					const paragraph = editor.model.getRoot('main')!.getChild(0);
					writer.insertText(' two', paragraph, 'end');
				});
				editor.editing.forceRender();
			});
			await expect(page.locator('.ck-word-count')).toContainText('Words: 2');
			await expect(page.locator('.ck-word-count')).toContainText('Characters: 7');
			await expect.poll(() => readWordCountStats(page)).toEqual({ words: 2, characters: 7 });
		},
		expect: {
			dataContains: ['one two'],
			domTextContains: ['one two'],
		},
	},
	{
		id: 'word-count-structural-boundaries',
		phase: 'P12',
		slice: 'S02',
		title: 'Word count separates block boundaries without adding synthetic characters',
		run: async page => {
			await setData(page, '<p>foo<strong>bar</strong></p><p>baz</p>');
			await expect.poll(() => readWordCountStats(page)).toEqual({ words: 2, characters: 9 });
			await expect(page.locator('.ck-word-count')).toContainText('Words: 2');
			await expect(page.locator('.ck-word-count')).toContainText('Characters: 9');
		},
		expect: {
			dataContains: ['foo<strong>bar</strong>', '<p>baz</p>'],
			domTextContains: ['foobarbaz'],
		},
	},
	{
		id: 'word-count-real-typing',
		phase: 'P12',
		slice: 'S02',
		title: 'Word count updates from real keyboard typing into the editable',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 'end');
			await editable(page).click();
			await page.keyboard.type('one two');
			await flushEditorCommands(page);

			await expect.poll(() => readWordCountStats(page)).toEqual({ words: 2, characters: 7 });
			await expect(page.locator('.ck-word-count')).toContainText('Words: 2');
			await expect(page.locator('.ck-word-count')).toContainText('Characters: 7');
		},
		expect: {
			dataContains: ['one two'],
			domTextContains: ['one two'],
		},
	},
	{
		id: 'word-count-ignores-object-metadata',
		phase: 'P12',
		slice: 'S02',
		title: 'Word count ignores image alt text and link metadata while counting surrounding text',
		run: async page => {
			await setData(
				page,
				`<p>Alpha</p>` +
					`<figure class="image"><img src="${PNG}" alt="Hidden Alt Words"></figure>` +
					`<p><a href="https://example.com/hidden-path">Beta</a></p>`,
			);

			await expect.poll(() => readWordCountStats(page)).toEqual({ words: 2, characters: 9 });
			await expect(page.locator('.ck-word-count')).toContainText('Words: 2');
			await expect(page.locator('.ck-word-count')).toContainText('Characters: 9');
		},
		expect: {
			dataContains: ['Alpha', 'Hidden Alt Words', 'hidden-path', 'Beta'],
			domTextContains: ['AlphaBeta'],
		},
	},
	{
		id: 'word-count-source-editing-refresh',
		phase: 'P12',
		slice: 'S02',
		title: 'Word count and editable DOM refresh after a source editing full-document replacement',
		run: async page => {
			await setData(page, '<p>Before source</p>');
			const toggle = page.locator('button[aria-label="Source editing"]').first();
			await clickPointerCenter(page, toggle);

			const source = page.locator('textarea[data-editor-clone-source-editing="true"]');
			await expect(source).toBeVisible();
			await source.fill('<p>Alpha beta</p><p>Gamma</p>');
			await clickPointerCenter(page, toggle);

			await expect(source).toHaveCount(0);
			await expect.poll(() => getData(page)).toBe('<p>Alpha beta</p><p>Gamma</p>');
			await expect.poll(() => readWordCountStats(page)).toEqual({ words: 3, characters: 15 });
			await expect(editable(page)).toContainText('Alpha betaGamma');
			await expect(editable(page)).not.toContainText('Before source');
		},
		expect: {
			dataContains: ['<p>Alpha beta</p>', '<p>Gamma</p>'],
			dataExcludes: ['Before source'],
			domTextContains: ['Alpha betaGamma'],
		},
	},
	{
		id: 'document-title-auto-heading-and-input',
		phase: 'P12',
		slice: 'S03',
		title: 'Document title auto-fills from the first heading and updates from toolbar input',
		run: async page => {
			await setData(page, '<h1>Auto Title</h1><p>Body</p>');
			const input = page.locator('input[aria-label="Document title"]');
			await expect(input).toHaveValue('Auto Title');
			await expect.poll(() => readDocumentTitle(page)).toBe('Auto Title');

			await input.fill('Manual Title');
			await expect.poll(() => readDocumentTitle(page)).toBe('Manual Title');
			await expect(input).toHaveValue('Manual Title');
		},
		expect: {
			dataContains: ['<h1>Auto Title</h1>', '<p>Body</p>'],
			domTextContains: ['Auto TitleBody'],
		},
	},
	{
		id: 'document-title-full-page-head-sync',
		phase: 'P12',
		slice: 'S03',
		title: 'Document title synchronizes full-page head title while preserving body data',
		run: async page => {
			await setData(
				page,
				'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Old</title></head><body><p>Body</p></body></html>',
			);
			await expect.poll(() => readDocumentTitle(page)).toBe('Old');
			const input = page.locator('input[aria-label="Document title"]');
			await expect(input).toHaveValue('Old');
			await input.fill('Manual Head Title');
			await expect.poll(() => readDocumentTitle(page)).toBe('Manual Head Title');
		},
		expect: {
			dataContains: ['<title>Manual Head Title</title>', '<meta charset="utf-8">', '<p>Body</p>'],
			dataExcludes: ['<title>Old</title>'],
			domTextContains: ['Body'],
		},
	},
	{
		id: 'document-title-clear-removes-full-page-title',
		phase: 'P12',
		slice: 'S03',
		title: 'Document title input can clear a full-page head title without deleting body data',
		run: async page => {
			await setData(page, '<html><head><title>Old</title></head><body><p>Body</p></body></html>');
			await expect.poll(() => readDocumentTitle(page)).toBe('Old');

			const input = page.locator('input[aria-label="Document title"]');
			await expect(input).toHaveValue('Old');
			await input.fill('');

			await expect.poll(() => readDocumentTitle(page)).toBeNull();
			await expect.poll(() => getData(page)).not.toContain('<title>');
			await expect(editable(page)).toContainText('Body');
		},
		expect: {
			dataContains: ['<p>Body</p>'],
			dataExcludes: ['<title>', '<title>Old</title>'],
			domTextContains: ['Body'],
		},
	},
	{
		id: 'document-title-fragment-manual-title-stays-metadata-only',
		phase: 'P12',
		slice: 'S03',
		title: 'Document title input does not inject title tags into editable fragments',
		run: async page => {
			await setData(page, '<h1>Fragment Head</h1><p>Body</p>');
			await expect.poll(() => readDocumentTitle(page)).toBe('Fragment Head');

			const input = page.locator('input[aria-label="Document title"]');
			await input.fill('Manual Fragment Title');

			await expect.poll(() => readDocumentTitle(page)).toBe('Manual Fragment Title');
			await expect.poll(() => getData(page)).not.toContain('<title>');
			await expect.poll(() => getData(page)).not.toContain('Manual Fragment Title');
		},
		expect: {
			dataContains: ['<h1>Fragment Head</h1>', '<p>Body</p>'],
			dataExcludes: ['<title>', 'Manual Fragment Title'],
			domTextContains: ['Fragment HeadBody'],
		},
	},
	{
		id: 'document-title-full-page-escapes-special-characters',
		phase: 'P12',
		slice: 'S03',
		title: 'Document title serializes special characters safely inside full-page head title',
		run: async page => {
			await setData(page, '<html><head></head><body><p>Body</p></body></html>');
			const input = page.locator('input[aria-label="Document title"]');

			await input.fill('A < B & C');

			await expect.poll(() => readDocumentTitle(page)).toBe('A < B & C');
			await expect.poll(() => getData(page)).toContain('<title>A &lt; B &amp; C</title>');
		},
		expect: {
			dataContains: ['<title>A &lt; B &amp; C</title>', '<p>Body</p>'],
			dataExcludes: ['<title>A < B & C</title>'],
			domTextContains: ['Body'],
		},
	},
	{
		id: 'email-helper-command-prepares-existing-table',
		phase: 'P12',
		slice: 'S04',
		title: 'Email helper command marks existing tables as layout/plain-output with inline export styles',
		run: async page => {
			await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
			const report = await page.evaluate(() => {
				const editor = (
					window as Window & {
						editor: {
							execute: (command: string) => unknown;
							editing: { forceRender: () => void };
						};
					}
				).editor;
				const result = editor.execute('emailHelper');
				editor.editing.forceRender();
				return result;
			});
			expect(report).toEqual({ tables: 1, plainOutputTables: 1, layoutTables: 1, widthTables: 1 });
			await expect.poll(() => getData(page)).toContain('class="editor-layout-table editor-table-plain-output"');
		},
		expect: {
			dataContains: [
				'style="width:100%;border-collapse:collapse;border-spacing:0"',
				'class="editor-layout-table editor-table-plain-output"',
				'role="presentation"',
				'<td style="padding:0;vertical-align:top"><p>A</p></td>',
			],
			domTextContains: ['AB'],
		},
	},
	{
		id: 'email-helper-final-html-strips-editor-classes',
		phase: 'P12',
		slice: 'S04',
		title: 'Email helper final HTML export strips editor classes after inline styles are present',
		run: async page => {
			await setData(page, '<table><tr><td><p>Email cell</p></td></tr></table>');
			await page.evaluate(() => {
				const editor = (
					window as Window & {
						editor: { execute: (command: string) => unknown; editing: { forceRender: () => void } };
					}
				).editor;
				editor.execute('emailHelper');
				editor.editing.forceRender();
			});

			const emailHtml = await readEmailHtml(page);
			expect(emailHtml).toContain('style="width:100%;border-collapse:collapse;border-spacing:0"');
			expect(emailHtml).toContain('role="presentation"');
			expect(emailHtml).toContain('Email cell');
			expect(emailHtml).not.toContain('editor-layout-table');
			expect(emailHtml).not.toContain('editor-table-plain-output');
		},
		expect: {
			dataContains: ['Email cell', 'class="editor-layout-table editor-table-plain-output"'],
			domTextContains: ['Email cell'],
		},
	},
];
