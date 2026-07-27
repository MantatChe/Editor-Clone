// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { collectOutlineEntries, DocumentOutlineEditing } from '@editor-clone/document-outline';
import {
	collectTocEntries,
	MAX_HEADING_LEVEL_ATTRIBUTE,
	TABLE_OF_CONTENTS_COMMAND,
	TableOfContentsEditing,
} from '@editor-clone/table-of-contents';
import { INSERT_FOOTNOTE_COMMAND, FootnoteEditing, collectFootnoteReferenceOrder } from '@editor-clone/footnote';
import { PAGE_BREAK_COMMAND, PAGE_BREAK_MODEL, PageBreakEditing } from '@editor-clone/page-break';
import {
	buildMarginBands,
	buildOverlayMetrics,
	computePageBreakOffsets,
	PaginationEditing,
	readPaginationSettings,
} from '@editor-clone/pagination';
import {
	computeMinimapMetrics,
	ContentMinimapEditing,
	readContentMinimapSettings,
	scrollTopFromMinimapClick,
} from '@editor-clone/content-minimap';
import { TestEditor, TestHeadings } from '../../packages/document-outline/tests/_helpers.js';

const PHASE10_PLUGINS = [
	Paragraph,
	TestHeadings,
	DocumentOutlineEditing,
	TableOfContentsEditing,
	FootnoteEditing,
	PageBreakEditing,
	PaginationEditing,
	ContentMinimapEditing,
] as const;

describe('P10 regression — outline input combinations', () => {
	it.each([
		{ label: 'paragraph only', html: '<p>Body</p>', texts: [] as string[] },
		{ label: 'single h1', html: '<h1>Title</h1>', texts: ['Title'] },
		{
			label: 'h1–h6 ladder',
			html: '<h1>L1</h1><h2>L2</h2><h3>L3</h3><h4>L4</h4><h5>L5</h5><h6>L6</h6>',
			texts: ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'],
		},
		{
			label: 'out-of-order levels',
			html: '<h3>Sub first</h3><h1>Title</h1><h2>Section</h2>',
			texts: ['Sub first', 'Title', 'Section'],
		},
		{
			label: 'headings separated by blocks',
			html: '<h1>A</h1><p>gap</p><h2>B</h2><h3>C</h3>',
			texts: ['A', 'B', 'C'],
		},
	])('$label → collectOutlineEntries', async ({ html, texts }) => {
		const editor = await TestEditor.create({}, [...PHASE10_PLUGINS]);
		editor.setData(html);
		const root = editor.model.getRoot('main')!;
		expect(collectOutlineEntries(root).map(entry => entry.text)).toEqual(texts);
		await editor.destroy();
	});
});

describe('P10 regression — TOC max heading level combinations', () => {
	it.each([
		{ maxLevel: 1, included: ['Title'], excluded: ['Section', 'Sub'] },
		{ maxLevel: 2, included: ['Title', 'Section'], excluded: ['Sub'] },
		{ maxLevel: 3, included: ['Title', 'Section', 'Sub'], excluded: [] as string[] },
		{ maxLevel: 6, included: ['Title', 'Section', 'Sub'], excluded: [] as string[] },
	])('maxLevel=$maxLevel filters serialized TOC', async ({ maxLevel, included, excluded }) => {
		const editor = await TestEditor.create({}, [...PHASE10_PLUGINS]);
		editor.setData('<h1>Title</h1><h2>Section</h2><h3>Sub</h3><p>Body</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root.getChild(3) as model.Element, 0));
		});
		editor.execute(TABLE_OF_CONTENTS_COMMAND);
		const toc = root.getChild(4) as model.Element;
		editor.model.change(writer => {
			writer.setAttribute(MAX_HEADING_LEVEL_ATTRIBUTE, maxLevel, toc);
		});

		const html = editor.getData();
		const navMatch = html.match(/<nav class="table-of-contents"[\s\S]*?<\/nav>/);
		expect(navMatch?.[0]).toBeTruthy();
		for (const text of included) {
			expect(navMatch?.[0]).toContain(text);
		}
		for (const text of excluded) {
			expect(navMatch?.[0]).not.toContain(text);
		}
		expect(collectTocEntries(editor, toc).map(entry => entry.text)).toEqual(included);
		await editor.destroy();
	});
});

describe('P10 regression — footnote and page-break input combinations', () => {
	it('inserts two footnotes in document order with sequential numbering', async () => {
		const editor = await TestEditor.create({}, [...PHASE10_PLUGINS]);
		editor.setData('<p>First</p><p>Second</p>');
		const root = editor.model.getRoot('main')!;

		for (const index of [0, 1]) {
			const paragraph = root.getChild(index) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			});
			editor.execute(INSERT_FOOTNOTE_COMMAND);
		}

		expect(collectFootnoteReferenceOrder(root)).toHaveLength(2);
		const html = editor.getData();
		expect(html).toMatch(/footnote-ref[^>]*>1<\//);
		expect(html).toMatch(/footnote-ref[^>]*>2<\//);
		expect(html).toContain('footnotes');
		await editor.destroy();
	});

	it.each([
		{ breaks: 1, childPattern: ['paragraph', PAGE_BREAK_MODEL, 'paragraph'] },
		{ breaks: 2, childPattern: ['paragraph', PAGE_BREAK_MODEL, 'paragraph', PAGE_BREAK_MODEL, 'paragraph'] },
	])('inserts $breaks manual page break(s)', async ({ breaks, childPattern }) => {
		const editor = await TestEditor.create({}, [...PHASE10_PLUGINS]);
		editor.setData('<p>Start</p>');
		const root = editor.model.getRoot('main')!;

		for (let i = 0; i < breaks; i++) {
			const paragraph = [...root.getChildren()]
				.reverse()
				.find(child => child instanceof model.Element && child.name === 'paragraph') as model.Element;
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			});
			editor.execute(PAGE_BREAK_COMMAND);
		}

		expect([...root.getChildren()].map(child => (child as model.Element).name)).toEqual(childPattern);
		expect(editor.getData().match(/class="page-break"/g)?.length).toBe(breaks);
		await editor.destroy();
	});
});

describe('P10 regression — pagination and minimap setting combinations', () => {
	it.each([
		{ marginTop: 48, marginBottom: 48, pageHeight: 1000, contentHeight: 2500, bandCount: 3 },
		{ marginTop: 96, marginBottom: 96, pageHeight: 800, contentHeight: 1600, bandCount: 2 },
		{ marginTop: 10, marginBottom: 10, pageHeight: 500, contentHeight: 500, bandCount: 1 },
	])(
		'marginTop=$marginTop pageHeight=$pageHeight → $bandCount margin bands',
		({ marginTop, marginBottom, pageHeight, contentHeight, bandCount }) => {
			const bands = buildMarginBands(contentHeight, pageHeight, marginTop, marginBottom);
			expect(bands).toHaveLength(bandCount);
			const metrics = buildOverlayMetrics(contentHeight, {
				pageWidth: 800,
				pageHeight,
				marginTop,
				marginBottom,
				marginLeft: 40,
				marginRight: 50,
			});
			expect(metrics.marginTop).toBe(marginTop);
			expect(metrics.breakOffsets).toEqual(computePageBreakOffsets(contentHeight, pageHeight));
		},
	);

	it.each([
		{ panelWidth: 80, contentHeight: 2000, scrollTop: 0, viewportHeight: 400, clickY: 40, expectedScroll: 200 },
		{ panelWidth: 120, contentHeight: 1000, scrollTop: 100, viewportHeight: 200, clickY: 60, expectedScroll: 300 },
		{ panelWidth: 96, contentHeight: 800, scrollTop: 0, viewportHeight: 800, clickY: 0, expectedScroll: 0 },
	])(
		'panelWidth=$panelWidth clickY=$clickY maps minimap click to scrollTop=$expectedScroll',
		({ panelWidth, contentHeight, scrollTop, viewportHeight, clickY, expectedScroll }) => {
			const metrics = computeMinimapMetrics(contentHeight, scrollTop, viewportHeight, 800, panelWidth);
			expect(scrollTopFromMinimapClick(clickY, metrics)).toBe(expectedScroll);
		},
	);

	it('reads pagination and minimap overrides from editor config', async () => {
		const editor = await TestEditor.create(
			{
				pagination: { pageHeight: 720, marginLeft: 32 },
				contentMinimap: { panelWidth: 88 },
			},
			[Paragraph, PaginationEditing, ContentMinimapEditing],
		);
		expect(readPaginationSettings(editor).pageHeight).toBe(720);
		expect(readPaginationSettings(editor).marginLeft).toBe(32);
		expect(readContentMinimapSettings(editor).panelWidth).toBe(88);
		await editor.destroy();
	});
});

describe('P10 regression — combined rich document round-trip', () => {
	it('preserves headings, TOC, footnote, and page breaks together', async () => {
		const editor = await TestEditor.create({}, [...PHASE10_PLUGINS]);
		editor.setData(
			'<h1>Guide</h1><h2>Chapter</h2><p>Intro</p>' +
				'<div class="page-break"></div>' +
				'<p>Annotated<sup class="footnote-ref" data-footnote-id="fn-1">1</sup></p>' +
				'<section class="footnotes"><ol><li data-footnote-id="fn-1"><p>See note</p></li></ol></section>',
		);
		const root = editor.model.getRoot('main')!;
		expect(collectOutlineEntries(root).map(entry => entry.text)).toEqual(['Guide', 'Chapter']);

		const bodyParagraph = root.getChild(3) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(bodyParagraph, 0));
		});
		editor.execute(TABLE_OF_CONTENTS_COMMAND);

		const html = editor.getData();
		expect(html).toContain('table-of-contents');
		expect(html).toContain('Guide');
		expect(html).toContain('Chapter');
		expect(html).toContain('page-break');
		expect(html).toContain('footnote-ref');
		expect(html).toContain('See note');
		expect(html).not.toMatch(/<nav[\s\S]*table-of-contents[\s\S]*<nav/);
		await editor.destroy();
	});
});
