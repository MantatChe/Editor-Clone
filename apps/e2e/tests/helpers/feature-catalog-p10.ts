// SPDX-License-Identifier: MIT

import { expect, type Page } from '@playwright/test';
import { getData, setSelectionInBlock } from './classic-editor.js';
import { clickPointerCenter, setData, type EditorEffectExpectation } from './toolbar-pointer.js';

export const P10_FEATURE_ROUNDS = Number(process.env.P10_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10);

export interface P10FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

export const P10_FEATURE_MATRIX: readonly P10FeatureProbe[] = [
	{
		id: 'document-outline',
		phase: 'P10',
		slice: 'S01',
		title: 'Document outline toggle shows sidebar panel',
		run: async page => {
			await setData(page, '<h1>Outline Title</h1><p>Body</p>');
			const toggle = page.locator('button[aria-label="Document outline"]').first();
			await clickPointerCenter(page, toggle);
			await expect(toggle).toHaveAttribute('aria-pressed', 'true');
			await expect(page.locator('.editor-document-outline')).toBeVisible();
			await expect(page.locator('.editor-document-outline')).toContainText('Outline Title');
		},
		expect: {
			dataContains: ['Outline Title'],
		},
	},
	{
		id: 'table-of-contents',
		phase: 'P10',
		slice: 'S02',
		title: 'Table of contents inserts a heading list widget',
		run: async page => {
			await setData(page, '<h1>Chapter</h1><p>Intro</p>');
			await setSelectionInBlock(page, 1, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Table of contents"]').first());
		},
		expect: {
			dataContains: ['table-of-contents', 'Chapter'],
			domSelectors: [{ selector: 'nav.table-of-contents', count: 1 }],
		},
	},
	{
		id: 'footnote',
		phase: 'P10',
		slice: 'S03',
		title: 'Footnote inserts reference marker and section',
		run: async page => {
			await setData(page, '<p>Annotated text</p>');
			await setSelectionInBlock(page, 0, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Footnote"]').first());
		},
		expect: {
			dataContains: ['footnote-ref', 'footnotes'],
		},
	},
	{
		id: 'page-break',
		phase: 'P10',
		slice: 'S04',
		title: 'Page break inserts a manual break widget',
		run: async page => {
			await setData(page, '<p>Before break</p>');
			await setSelectionInBlock(page, 0, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Page break"]').first());
		},
		expect: {
			dataContains: ['page-break'],
			domSelectors: [{ selector: '.page-break', count: 1 }],
		},
	},
	{
		id: 'pagination',
		phase: 'P10',
		slice: 'S05',
		title: 'Pagination toggle renders page boundary overlay',
		run: async page => {
			await setData(page, '<p>Pagination layout probe</p>');
			const toggle = page.locator('button[aria-label="Pagination"]').first();
			await clickPointerCenter(page, toggle);
			await expect(toggle).toHaveAttribute('aria-pressed', 'true');
			await expect(page.locator('.editor-pagination-overlay')).toBeVisible();
		},
		expect: {
			dataContains: ['Pagination layout probe'],
		},
	},
	{
		id: 'content-minimap',
		phase: 'P10',
		slice: 'S06',
		title: 'Content minimap toggle shows sidebar preview',
		run: async page => {
			await setData(page, '<p>Minimap preview probe</p>');
			const toggle = page.locator('button[aria-label="Content minimap"]').first();
			await clickPointerCenter(page, toggle);
			await expect(toggle).toHaveAttribute('aria-pressed', 'true');
			await expect(page.locator('.editor-content-minimap')).toBeVisible();
		},
		expect: {
			dataContains: ['Minimap preview probe'],
		},
	},
];

/** Cross-feature probes with varied document inputs (nested headings, multiples, combined widgets). */
export const P10_COMBINATION_MATRIX: readonly P10FeatureProbe[] = [
	{
		id: 'outline-nested-headings',
		phase: 'P10',
		slice: 'S01',
		title: 'Document outline lists h1–h3 in document order',
		run: async page => {
			await setData(page, '<h1>Root</h1><h2>Section</h2><h3>Subsection</h3><p>Body</p>');
			const toggle = page.locator('button[aria-label="Document outline"]').first();
			await clickPointerCenter(page, toggle);
			const panel = page.locator('.editor-document-outline');
			await expect(panel).toContainText('Root');
			await expect(panel).toContainText('Section');
			await expect(panel).toContainText('Subsection');
		},
		expect: {
			dataContains: ['Root', 'Section', 'Subsection'],
		},
	},
	{
		id: 'toc-nested-headings',
		phase: 'P10',
		slice: 'S02',
		title: 'Table of contents serializes nested heading levels',
		run: async page => {
			await setData(page, '<h1>Part</h1><h2>Chapter</h2><h3>Topic</h3><p>Text</p>');
			await setSelectionInBlock(page, 3, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Table of contents"]').first());
			const data = await getData(page);
			expect(data).toMatch(/<nav class="table-of-contents"[\s\S]*Part[\s\S]*<ol[\s\S]*Chapter[\s\S]*Topic/);
		},
		expect: {
			dataContains: ['table-of-contents', 'Part', 'Chapter', 'Topic'],
		},
	},
	{
		id: 'footnote-double',
		phase: 'P10',
		slice: 'S03',
		title: 'Two footnotes receive sequential markers',
		run: async page => {
			await setData(page, '<p>Alpha</p><p>Beta</p>');
			await setSelectionInBlock(page, 0, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Footnote"]').first());
			await setSelectionInBlock(page, 1, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Footnote"]').first());
		},
		expect: {
			dataContains: ['footnote-ref', 'footnotes', 'Alpha', 'Beta'],
			domSelectors: [{ selector: 'sup.footnote-ref', count: 2 }],
		},
	},
	{
		id: 'page-break-double',
		phase: 'P10',
		slice: 'S04',
		title: 'Two consecutive page breaks insert two widgets',
		run: async page => {
			await setData(page, '<p>Segment A</p>');
			await setSelectionInBlock(page, 0, 'end');
			const button = page.locator('button[aria-label="Page break"]').first();
			await clickPointerCenter(page, button);
			await setSelectionInBlock(page, 2, 'end');
			await clickPointerCenter(page, button);
		},
		expect: {
			dataContains: ['page-break', 'Segment A'],
			domSelectors: [{ selector: '.page-break', count: 2 }],
		},
	},
	{
		id: 'rich-document',
		phase: 'P10',
		slice: 'S01-S06',
		title: 'Combined headings, TOC, footnote, and page break coexist',
		run: async page => {
			await setData(
				page,
				'<h1>Manual</h1><h2>Setup</h2><p>Step one</p><div class="page-break"></div><p>Step two</p>',
			);
			await setSelectionInBlock(page, 2, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Table of contents"]').first());
			await setSelectionInBlock(page, 2, 'end');
			await clickPointerCenter(page, page.locator('button[aria-label="Footnote"]').first());
			const data = await getData(page);
			expect(data).toContain('table-of-contents');
			expect(data).toContain('footnote-ref');
			await clickPointerCenter(page, page.locator('button[aria-label="Document outline"]').first());
			await expect(page.locator('.editor-document-outline')).toBeVisible();
			await clickPointerCenter(page, page.locator('button[aria-label="Pagination"]').first());
			await expect(page.locator('.editor-pagination-overlay')).toBeVisible();
			await clickPointerCenter(page, page.locator('button[aria-label="Content minimap"]').first());
			await expect(page.locator('.editor-content-minimap')).toBeVisible();
		},
		expect: {
			dataContains: ['Manual', 'Setup', 'table-of-contents', 'footnote-ref', 'page-break'],
		},
	},
];
