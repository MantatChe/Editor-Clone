// SPDX-License-Identifier: MIT

import { expect, type Page } from '@playwright/test';
import { editable, flushEditorCommands, setSelectionInBlock } from './classic-editor.js';
import { clickPointerCenter, setData, type EditorEffectExpectation } from './toolbar-pointer.js';

export const P9_FEATURE_ROUNDS = Number(process.env.P9_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10);

export interface P9FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

async function openFindReplacePanel(page: Page): Promise<void> {
	await clickPointerCenter(page, page.locator('.ck-find-and-replace > button[aria-label="Find and replace"]'));
	await expect(page.locator('.ck-find-and-replace__panel:not([hidden])')).toBeVisible();
}

async function openSpecialCharactersPanel(page: Page): Promise<void> {
	await clickPointerCenter(
		page,
		page.locator('.ck-special-characters-dialog > button[aria-label="Special characters"]'),
	);
	await expect(page.locator('.ck-special-characters-dialog__panel:not([hidden])')).toBeVisible();
}

async function typeInEditable(page: Page, text: string): Promise<void> {
	await editable(page).click();
	await page.keyboard.type(text);
	await page.evaluate(() => {
		(window as Window & { editor: { editing: { forceRender: () => void } } }).editor.editing.forceRender();
	});
	await flushEditorCommands(page);
}

async function openEmojiPanel(page: Page): Promise<void> {
	await clickPointerCenter(page, page.locator('.ck-emoji-dialog > button[aria-label="Emoji"]'));
	await expect(page.locator('.ck-emoji-dialog__panel:not([hidden])')).toBeVisible();
}

export const P9_FEATURE_MATRIX: readonly P9FeatureProbe[] = [
	{
		id: 'find',
		phase: 'P9',
		slice: 'S01',
		title: 'Find highlights matches via toolbar panel',
		run: async page => {
			await setData(page, '<p>alpha beta gamma</p>');
			await openFindReplacePanel(page);
			await page.locator('input[aria-label="Find text"]').fill('beta');
			await clickPointerCenter(page, page.locator('.ck-find-and-replace__panel button[aria-label="Find"]'));
			await expect(page.locator('.ck-find-and-replace__panel')).toContainText('1 of 1');
		},
		expect: {
			dataContains: ['beta'],
		},
	},
	{
		id: 'replace',
		phase: 'P9',
		slice: 'S01',
		title: 'Replace updates the active match',
		run: async page => {
			await setData(page, '<p>foo bar foo</p>');
			await openFindReplacePanel(page);
			await page.locator('input[aria-label="Find text"]').fill('foo');
			await page.locator('input[aria-label="Replacement text"]').fill('baz');
			await clickPointerCenter(page, page.locator('.ck-find-and-replace__panel button[aria-label="Find"]'));
			await clickPointerCenter(page, page.locator('.ck-find-and-replace__panel button[aria-label="Replace"]'));
		},
		expect: {
			dataContains: ['<p>baz bar foo</p>'],
		},
	},
	{
		id: 'replace-all',
		phase: 'P9',
		slice: 'S01',
		title: 'Replace all updates every match',
		run: async page => {
			await setData(page, '<p>one two one</p>');
			await openFindReplacePanel(page);
			await page.locator('input[aria-label="Find text"]').fill('one');
			await page.locator('input[aria-label="Replacement text"]').fill('many');
			await clickPointerCenter(page, page.locator('.ck-find-and-replace__panel button[aria-label="Find"]'));
			await clickPointerCenter(
				page,
				page.locator('.ck-find-and-replace__panel button[aria-label="Replace all"]'),
			);
		},
		expect: {
			dataContains: ['<p>many two many</p>'],
			dataExcludes: ['>one<'],
		},
	},
	{
		id: 'special-char',
		phase: 'P9',
		slice: 'S02',
		title: 'Special characters dialog inserts currency symbol',
		run: async page => {
			await setData(page, '<p>Price </p>');
			await setSelectionInBlock(page, 0, 'end');
			await openSpecialCharactersPanel(page);
			await clickPointerCenter(
				page,
				page.locator('.ck-special-characters-dialog__grid button[aria-label="Insert €"]'),
			);
		},
		expect: {
			dataContains: ['€'],
			domTextContains: ['€'],
		},
	},
	{
		id: 'show-blocks',
		phase: 'P9',
		slice: 'S03',
		title: 'Show blocks toggle adds root outline class',
		run: async page => {
			await setData(page, '<p>Block outline probe</p>');
			const toggle = page.locator('button[aria-label="Show blocks"]').first();
			await clickPointerCenter(page, toggle);
			await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		},
		expect: {
			dataContains: ['Block outline probe'],
		},
	},
	{
		id: 'autoformat-bold',
		phase: 'P9',
		slice: 'S04',
		title: 'Autoformat applies bold from ** markers',
		run: async page => {
			await setData(page, '<p></p>');
			await typeInEditable(page, '**bold** ');
		},
		expect: {
			dataContains: ['<strong>bold</strong>'],
			domSelectors: [{ selector: 'strong', count: 1 }],
		},
	},
	{
		id: 'autoformat-italic',
		phase: 'P9',
		slice: 'S04',
		title: 'Autoformat applies italic from * markers',
		run: async page => {
			await setData(page, '<p></p>');
			await typeInEditable(page, '*italic* ');
		},
		expect: {
			dataContains: ['<em>italic</em>'],
			domSelectors: [{ selector: 'em', count: 1 }],
		},
	},
	{
		id: 'autoformat-heading',
		phase: 'P9',
		slice: 'S04',
		title: 'Autoformat converts ## prefix to heading',
		run: async page => {
			await setData(page, '<p></p>');
			await typeInEditable(page, '## Title');
		},
		expect: {
			dataContains: ['<h2>Title</h2>'],
			domSelectors: [{ selector: 'h2', count: 1 }],
		},
	},
	{
		id: 'autoformat-code-block',
		phase: 'P9',
		slice: 'S04',
		title: 'Autoformat opens code block from fence',
		run: async page => {
			await setData(page, '<p></p>');
			await typeInEditable(page, '```');
		},
		expect: {
			dataContains: ['<pre'],
			domSelectors: [{ selector: 'pre.editor-code-block', count: 1 }],
		},
	},
	{
		id: 'emoji-toolbar',
		phase: 'P9',
		slice: 'S05',
		title: 'Emoji dialog inserts selected emoji',
		run: async page => {
			await setData(page, '<p>Hello</p>');
			await setSelectionInBlock(page, 0, 'end');
			await openEmojiPanel(page);
			await page.locator('.ck-emoji-dialog__panel input[aria-label="Search emoji"]').fill('party');
			await clickPointerCenter(
				page,
				page.locator('.ck-emoji-dialog__panel .ck-emoji-picker__item').filter({ hasText: '🎉' }).first(),
			);
		},
		expect: {
			dataContains: ['🎉'],
			domTextContains: ['🎉'],
		},
	},
	{
		id: 'auto-text-transform-symbols',
		phase: 'P9',
		slice: 'S06',
		title: 'Automatic text transformations replace symbols and fractions',
		run: async page => {
			await setData(page, '<p></p>');
			await typeInEditable(page, '(c) 1/2 -- ');
		},
		expect: {
			dataContains: ['©', '½', '–'],
			dataExcludes: ['(c)', '1/2', '--'],
		},
	},
	{
		id: 'emoji-colon',
		phase: 'P9',
		slice: 'S05',
		title: 'Colon trigger opens contextual picker and inserts emoji',
		run: async page => {
			await setData(page, '<p>Hi </p>');
			await setSelectionInBlock(page, 0, 'end');
			await typeInEditable(page, ':grinning');
			await expect(page.locator('.ck-emoji-contextual')).toBeVisible();
			await page.keyboard.press('Enter');
		},
		expect: {
			dataContains: ['Hi 😀'],
			dataExcludes: [':grinning'],
		},
	},
];
