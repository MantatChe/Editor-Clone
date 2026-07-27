// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import {
	PAGINATION_COMMAND,
	PAGINATION_ROOT_CLASS,
	PAGINATION_STYLE_ID,
	Pagination,
	PaginationEditing,
	buildMarginBands,
	buildOverlayMetrics,
	computePageBreakOffsets,
	installPaginationStyles,
	readPaginationSettings,
	renderPaginationOverlay,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('computePageBreakOffsets', () => {
	it('returns break offsets at each page boundary', () => {
		expect(computePageBreakOffsets(500, 200)).toEqual([200, 400]);
		expect(computePageBreakOffsets(200, 200)).toEqual([]);
	});
});

describe('buildOverlayMetrics', () => {
	it('includes margins and page width from settings', () => {
		const metrics = buildOverlayMetrics(2500, {
			pageWidth: 800,
			pageHeight: 1000,
			marginTop: 10,
			marginBottom: 10,
			marginLeft: 40,
			marginRight: 50,
		});
		expect(metrics.breakOffsets).toEqual([1000, 2000]);
		expect(metrics.marginLeft).toBe(40);
		expect(metrics.marginRight).toBe(50);
		expect(metrics.marginTop).toBe(10);
		expect(metrics.marginBottom).toBe(10);
		expect(metrics.pageWidth).toBe(800);
	});

	it('builds vertical margin bands for each page', () => {
		const bands = buildMarginBands(2500, 1000, 96, 96);
		expect(bands).toEqual([
			{ top: 96, bottom: 904 },
			{ top: 1096, bottom: 1904 },
			{ top: 2096, bottom: 2404 },
		]);
	});
});

describe('renderPaginationOverlay', () => {
	it('positions the right margin guide at the printable width', () => {
		const container = document.createElement('div');
		const metrics = buildOverlayMetrics(1200, {
			pageWidth: 800,
			pageHeight: 1000,
			marginTop: 96,
			marginBottom: 96,
			marginLeft: 40,
			marginRight: 50,
		});
		renderPaginationOverlay(container, metrics);
		const rightGuide = container.querySelector('.editor-pagination-margin--right') as HTMLElement;
		expect(rightGuide.style.left).toBe('840px');
		expect(container.querySelectorAll('.editor-pagination-margin--top')).toHaveLength(2);
	});
});

describe('installPaginationStyles', () => {
	it('installs overlay stylesheet rules', () => {
		installPaginationStyles();
		const style = document.getElementById(PAGINATION_STYLE_ID);
		expect(style?.textContent).toContain('editor-pagination-break');
	});
});

describe('PaginationEditing', () => {
	it('reads pagination settings from editor config', async () => {
		const editor = await TestEditor.create(
			{
				pagination: { pageHeight: 900, marginLeft: 48 },
			},
			[Paragraph, PaginationEditing],
		);
		const settings = readPaginationSettings(editor);
		expect(settings.pageHeight).toBe(900);
		expect(settings.marginLeft).toBe(48);
		await editor.destroy();
	});

	it('toggles pagination visibility via command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, PaginationEditing]);
		const command = editor.commands.get(PAGINATION_COMMAND);
		expect(command?.value).toBe(false);
		editor.execute(PAGINATION_COMMAND);
		expect(command?.value).toBe(true);
		editor.execute(PAGINATION_COMMAND);
		expect(command?.value).toBe(false);
		await editor.destroy();
	});

	it('applies a root class on the editable when enabled', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Pagination, PaginationEditing]);
		const editable = document.createElement('div');
		editable.className = 'ck-editor__editable';
		(editor.ui as TestEditor['ui'] & { view?: { editableView?: { element: HTMLElement } } }).view = {
			editableView: { element: editable },
		};

		editor.execute(PAGINATION_COMMAND);
		expect(editable.classList.contains(PAGINATION_ROOT_CLASS)).toBe(true);
		await editor.destroy();
	});

	it('registers a toolbar toggle component', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Pagination]);
		expect(editor.ui.componentFactory.has(PAGINATION_COMMAND)).toBe(true);
		const button = editor.ui.componentFactory.create(PAGINATION_COMMAND);
		expect(button).toBeTruthy();
		await editor.destroy();
	});
});
