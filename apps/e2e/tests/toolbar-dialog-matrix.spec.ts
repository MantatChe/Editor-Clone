// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	TOOLBAR_MATRIX_ROUNDS,
	bootEditor,
	clickPointerCenter,
	expectEditorEffects,
	expectToolbarIconVisible,
	pointerApplyBookmark,
	pointerApplyImageAlt,
	pointerApplyImageLink,
	pointerApplyLink,
	pointerApplyListProperties,
	pointerInsertImage,
	pointerLinkToBookmark,
	pointerSelectFirstBlockImage,
	pointerToggleLegalList,
	prepareNestedNumberedListSelection,
	prepareNumberedListSelection,
	setData,
} from './helpers/toolbar-pointer.js';
import { editable } from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

/** Single-operation scenarios — each runs TOOLBAR_MATRIX_ROUNDS times. */
const ATOMIC_SCENARIOS = [
	{
		id: 'link-url',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Open docs now</p>');
			await pointerApplyLink(page, 'https://example.test/docs', 0, 5, 9);
		},
		expect: {
			dataContains: ['<a href="https://example.test/docs"', '>docs</a>'],
			domSelectors: [{ selector: 'a[href="https://example.test/docs"]' }],
			domTextContains: ['docs'],
		},
	},
	{
		id: 'bookmark-anchor',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Section target</p>');
			await pointerApplyBookmark(page, 'intro', 0, 0);
		},
		expect: {
			dataContains: ['<a id="intro"', 'class="ck-bookmark"'],
			domSelectors: [{ selector: 'a#intro.ck-bookmark' }],
			domTextContains: ['Section target'],
		},
	},
	{
		id: 'insert-image',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Anchor</p>');
			await pointerInsertImage(page, 'https://example.test/base.png', 'Base alt', 0, 0);
		},
		expect: {
			dataContains: ['<figure class="image"><img src="https://example.test/base.png" alt="Base alt">'],
			domSelectors: [{ selector: 'figure.image img[src="https://example.test/base.png"]' }],
			domAttributes: [{ selector: 'figure.image img', attribute: 'alt', value: 'Base alt' }],
		},
	},
] as const;

/** List properties boolean lattice: start × reversed. */
const LIST_PROPERTY_COMBOS = [
	{
		id: 'start-only',
		start: '3',
		reversed: false,
		dataContains: ['start="3"'],
		dataExcludes: ['reversed="reversed"'],
	},
	{
		id: 'reversed-only',
		start: '',
		reversed: true,
		dataContains: ['reversed="reversed"'],
		dataExcludes: ['start="3"'],
	},
	{ id: 'start-and-reversed', start: '3', reversed: true, dataContains: ['start="3"', 'reversed="reversed"'] },
	{
		id: 'cleared-start',
		start: '',
		reversed: false,
		dataContains: ['<ol><li>One</li>'],
		dataExcludes: ['start="3"', 'reversed="reversed"'],
	},
] as const;

/** Ordered multi-step chains — permutations of toolbar dialog flows. */
const CHAIN_SCENARIOS = [
	{
		id: 'bookmark-then-link',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Section target</p>');
			await pointerApplyBookmark(page, 'intro', 0, 0);
			await pointerLinkToBookmark(page, 'intro', 0, 9, 15);
		},
		expect: {
			dataContains: ['<a id="intro"', '<a href="#intro">target</a>'],
			domSelectors: [{ selector: 'a[href="#intro"]' }],
			domTextContains: ['Section', 'target'],
		},
	},
	{
		id: 'insert-image-then-alt',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Before</p>');
			await pointerInsertImage(page, 'https://example.test/stack.png', '', 0, 6);
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageAlt(page, 'Stack alt');
		},
		expect: {
			dataContains: ['src="https://example.test/stack.png"', 'alt="Stack alt"'],
			domAttributes: [{ selector: 'figure.image img', attribute: 'alt', value: 'Stack alt' }],
		},
	},
	{
		id: 'insert-image-then-link',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Before</p>');
			await pointerInsertImage(page, 'https://example.test/linkable.png', 'Linkable', 0, 6);
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageLink(page, 'https://example.test/gallery');
		},
		expect: {
			dataContains: ['<a href="https://example.test/gallery">', 'linkable.png'],
			domSelectors: [{ selector: 'figure.image a[href="https://example.test/gallery"] img' }],
		},
	},
	{
		id: 'insert-image-alt-link-full-stack',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Before</p>');
			await pointerInsertImage(page, 'https://example.test/full.png', 'Initial', 0, 6);
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageAlt(page, 'Final alt');
			await pointerApplyImageLink(page, 'https://example.test/full');
		},
		expect: {
			dataContains: ['alt="Final alt"', 'href="https://example.test/full"'],
			domAttributes: [
				{ selector: 'figure.image img', attribute: 'alt', value: 'Final alt' },
				{ selector: 'figure.image a', attribute: 'href', value: 'https://example.test/full' },
			],
		},
	},
	{
		id: 'list-properties-then-legal',
		run: async (page: import('@playwright/test').Page) => {
			await prepareNestedNumberedListSelection(page);
			await pointerApplyListProperties(page, { start: '4', reversed: true });
			await pointerToggleLegalList(page);
		},
		expect: {
			dataContains: ['start="4"', 'reversed="reversed"'],
			domAttributes: [{ selector: 'ol', attribute: 'data-editor-clone-legal-list', value: 'true' }],
		},
	},
	{
		id: 'link-then-bold-dom-selection',
		run: async (page: import('@playwright/test').Page) => {
			await setData(page, '<p>Alpha beta</p>');
			await pointerApplyLink(page, 'https://example.test/alpha', 0, 0, 5);
			const editableEl = page.locator('[data-editor-clone-editable="true"]');
			await editableEl.click();
			await page.keyboard.press('Home');
			await page.keyboard.down('Shift');
			for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
			await page.keyboard.up('Shift');
			await clickPointerCenter(
				page,
				page.getByRole('toolbar', { name: 'Editor toolbar' }).getByLabel('Bold', { exact: true }),
			);
		},
		expect: {
			dataContains: ['href="https://example.test/alpha"', '<strong>Alpha</strong></a> beta'],
			domSelectors: [{ selector: 'a strong' }],
			domTextContains: ['Alpha', 'beta'],
		},
	},
] as const;

/** Pairwise dialog trigger icon grid — every trigger checked each round. */
const DIALOG_TRIGGERS = [
	{ selector: '.ck-editor > .ck-toolbar .ck-link-dialog > button[aria-label="Link"]', label: 'Link' },
	{ selector: '.ck-bookmark-dialog > button[aria-label="Bookmark"]', label: 'Bookmark' },
	{ selector: '.ck-list-properties-dialog > button[aria-label="List properties"]', label: 'List properties' },
	{ selector: '.ck-image-insert-url-dialog > button[aria-label="Insert image"]', label: 'Insert image' },
] as const;

const safeRounds = clampFeatureRounds(TOOLBAR_MATRIX_ROUNDS);

test.describe(`toolbar dialog matrix (${TOOLBAR_MATRIX_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= safeRounds; round++) {
		const suffix = featureRoundSuffix(round, safeRounds);

		test(`all dialog triggers keep visible SVG icons${suffix}`, async ({ page }) => {
			await bootEditor(page);
			for (const trigger of DIALOG_TRIGGERS) {
				await expectToolbarIconVisible(page.locator(trigger.selector), trigger.label);
			}
		});

		for (const scenario of ATOMIC_SCENARIOS) {
			test(`atomic/${scenario.id}${suffix}`, async ({ page }) => {
				await bootEditor(page);
				await scenario.run(page);
				await expectEditorEffects(page, scenario.expect);
			});
		}

		for (const combo of LIST_PROPERTY_COMBOS) {
			test(`list-properties/${combo.id}${suffix}`, async ({ page }) => {
				await bootEditor(page);
				await prepareNumberedListSelection(page);
				await pointerApplyListProperties(page, { start: combo.start, reversed: combo.reversed });
				const dataExcludes = 'dataExcludes' in combo ? [...combo.dataExcludes] : undefined;
				await expectEditorEffects(page, {
					dataContains: [...combo.dataContains],
					dataExcludes,
					domSelectors: [{ selector: 'ol li', count: 2 }],
				});
				if (combo.start === '3') {
					await expect(editable(page).locator('ol').first()).toHaveAttribute('start', '3');
				}
				if (combo.reversed) {
					await expect(editable(page).locator('ol').first()).toHaveAttribute('reversed', 'reversed');
				}
			});
		}

		for (const chain of CHAIN_SCENARIOS) {
			test(`chain/${chain.id}${suffix}`, async ({ page }) => {
				await bootEditor(page);
				await chain.run(page);
				await expectEditorEffects(page, chain.expect);
			});
		}

		test(`legal-list-only toggles view marker${suffix}`, async ({ page }) => {
			await bootEditor(page);
			await prepareNestedNumberedListSelection(page);
			await pointerToggleLegalList(page);
			await expectEditorEffects(page, {
				domAttributes: [{ selector: 'ol', attribute: 'data-editor-clone-legal-list', value: 'true' }],
			});
		});

		test(`list-properties panel opens without blocking legal-list click${suffix}`, async ({ page }) => {
			await bootEditor(page);
			await prepareNestedNumberedListSelection(page);
			await expectToolbarIconVisible(
				page.locator('.ck-list-properties-dialog > button[aria-label="List properties"]'),
				'List properties',
			);
			await pointerToggleLegalList(page);
			await expect(editable(page).locator('ol[data-editor-clone-legal-list="true"]').first()).toBeVisible();
		});
	}
});
