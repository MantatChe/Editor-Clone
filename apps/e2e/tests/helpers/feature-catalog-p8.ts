// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { editable, getData, setSelectionInBlock } from './classic-editor.js';
import { clickPointerCenter, setData, type EditorEffectExpectation } from './toolbar-pointer.js';

export const P8_FEATURE_ROUNDS = Number(process.env.P8_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10);

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../../tests/fixtures');

export interface P8FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

function readFixture(...parts: string[]): string {
	return readFileSync(resolve(FIXTURE_ROOT, ...parts), 'utf8').trim();
}

export const P8_FEATURE_MATRIX: readonly P8FeatureProbe[] = [
	{
		id: 'general-html-support-allowed-section',
		phase: 'P8',
		slice: 'S01',
		title: 'General HTML Support preserves an explicitly allowed unknown block',
		run: async page => {
			await setData(page, readFixture('ghs', 'unknown-block', 'input.html'));
		},
		expect: {
			dataContains: ['<section class="note">Hello</section>'],
			domSelectors: [{ selector: '[data-editor-clone-ghs="true"].editor-ghs-object', count: 1 }],
			domTextContains: ['Hello'],
		},
	},
	{
		id: 'html-embed',
		phase: 'P8',
		slice: 'S02',
		title: 'HTML embed dialog inserts a sandboxed widget',
		run: async page => {
			await setData(page, '<p>Intro</p>');
			await setSelectionInBlock(page, 0, 'end');
			const trigger = page.locator('.ck-html-embed-dialog button').first();
			await clickPointerCenter(page, trigger);
			await page
				.locator('.ck-html-embed-dialog textarea')
				.fill(readFixture('html-embed', 'basic-block', 'input.html'));
			await clickPointerCenter(
				page,
				page.locator('.ck-html-embed-dialog button', { hasText: 'Apply embed HTML' }),
			);
		},
		expect: {
			dataContains: ['raw-html-embed', 'Embed body'],
			domSelectors: [{ selector: '.raw-html-embed', count: 1 }],
		},
	},
	{
		id: 'html-comment',
		phase: 'P8',
		slice: 'S03',
		title: 'HTML comments round-trip through setData/getData',
		run: async page => {
			await setData(page, readFixture('html-comments', 'inline-paragraph', 'input.html'));
			const data = await getData(page);
			expect(data).toContain('<!-- note -->');
		},
		expect: {
			dataContains: ['<!-- note -->', 'Before', 'After'],
		},
	},
	{
		id: 'source-editing',
		phase: 'P8',
		slice: 'S05',
		title: 'Source editing toggle shows textarea with current HTML',
		run: async page => {
			await setData(page, '<p>Source probe</p>');
			const toggle = page.locator('button[aria-label="Source editing"]').first();
			await clickPointerCenter(page, toggle);
			await expect(toggle).toHaveAttribute('aria-pressed', 'true');
			await expect(page.locator('textarea[data-editor-clone-source-editing="true"]')).toBeVisible();
		},
		expect: {
			dataContains: ['Source probe'],
		},
	},
	{
		id: 'source-editing-replaces-document-dom',
		phase: 'P8',
		slice: 'S05',
		title: 'Source editing exit replaces the editable DOM without retaining stale blocks',
		run: async page => {
			await setData(page, '<p>Old source body</p>');
			const toggle = page.locator('button[aria-label="Source editing"]').first();
			await clickPointerCenter(page, toggle);

			const source = page.locator('textarea[data-editor-clone-source-editing="true"]');
			await expect(source).toBeVisible();
			await source.fill('<p>One</p><p>Two</p>');
			await clickPointerCenter(page, toggle);

			await expect(source).toHaveCount(0);
			await expect.poll(() => getData(page)).toBe('<p>One</p><p>Two</p>');
			await expect(editable(page)).toContainText('OneTwo');
			await expect(editable(page)).not.toContainText('Old source body');
		},
		expect: {
			dataContains: ['<p>One</p>', '<p>Two</p>'],
			dataExcludes: ['Old source body'],
			domTextContains: ['OneTwo'],
		},
	},
	{
		id: 'full-page-html-head-preserved',
		phase: 'P8',
		slice: 'S07',
		title: 'Full-page HTML round-trip preserves head metadata while rendering the body',
		run: async page => {
			await setData(page, readFixture('full-page', 'basic-head-metadata', 'input.html'));
		},
		expect: {
			dataContains: [
				'<!DOCTYPE html>',
				'<html lang="en">',
				'<title>Page</title>',
				'<link rel="stylesheet" href="/app.css">',
				'<p>Hello</p>',
			],
			domTextContains: ['Hello'],
		},
	},
];
