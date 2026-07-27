// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import {
	editable,
	selectBlockRange,
	selectRootChildren,
	setSelectionInBlock,
	setSelectionInListItem,
} from './classic-editor.js';
import {
	refreshCommands,
	seedBlockImage,
	seedSimpleTable,
	selectFirstTableCell,
	selectFirstTableCellRange,
	selectTableCells,
} from './table-context.js';
import {
	clickPointerCenter,
	type EditorEffectExpectation,
	pointerApplyBookmark,
	pointerApplyImageAlt,
	pointerApplyImageLink,
	pointerApplyLink,
	pointerApplyTableCaption,
	pointerApplyListProperties,
	pointerInsertImage,
	pointerLinkToBookmark,
	pointerSelectFirstBlockImage,
	pointerToggleLegalList,
	prepareNestedNumberedListSelection,
	prepareNumberedListSelection,
	setData,
} from './toolbar-pointer.js';
import { EXPANDED_FEATURE_MATRIX } from './feature-catalog-expanded.js';

export const P_ALL_FEATURE_ROUNDS = Number(process.env.P_ALL_FEATURE_ROUNDS ?? 10);

export interface FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

async function selectListItemTextRange(
	page: Page,
	listIndex: number,
	itemIndex: number,
	start: number,
	end: number,
): Promise<void> {
	await page.evaluate(
		([li, ii, rangeStart, rangeEnd]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (
								name: string,
							) => { getChild: (index: number) => { getChild: (index: number) => unknown } } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(li as number);
				const item = (list as { getChild: (index: number) => unknown }).getChild(ii as number);
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(item, rangeStart as number),
						writer.createPositionAt(item, rangeEnd as number),
					),
				);
			});
			editor.editing.forceRender();
		},
		[listIndex, itemIndex, start, end],
	);
}

async function selectBlockquoteParagraphRange(page: Page, start: number, end: number): Promise<void> {
	await page.evaluate(
		([rangeStart, rangeEnd]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (
								name: string,
							) => { getChild: (index: number) => { getChild: (index: number) => unknown } } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.model.change(writer => {
				const blockquote = editor.model.getRoot('main')!.getChild(0);
				const paragraph = (blockquote as { getChild: (index: number) => unknown }).getChild(0);
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(paragraph, rangeStart as number),
						writer.createPositionAt(paragraph, rangeEnd as number),
					),
				);
			});
			editor.editing.forceRender();
		},
		[start, end],
	);
}

async function pointerToolbar(page: Page, label: string): Promise<void> {
	await clickPointerCenter(page, page.locator(`button[aria-label="${label}"]`).first());
}

async function pointerSelect(page: Page, label: string, value: string): Promise<void> {
	const select = page.locator(`select[aria-label="${label}"]`).first();
	await select.scrollIntoViewIfNeeded();
	await select.selectOption(value);
}

async function typeInEditable(page: Page, text: string): Promise<void> {
	await editable(page).click();
	await page.keyboard.type(text);
}

export const ALL_FEATURE_PROBES: readonly FeatureProbe[] = [
	// ── P0 / S12 core ─────────────────────────────────────────
	{
		id: 'undo',
		phase: 'P0',
		slice: 'S12',
		title: 'Undo removes last typed character',
		run: async page => {
			await setData(page, '<p></p>');
			await editable(page).click();
			await page.keyboard.type('x');
			await pointerToolbar(page, 'Undo');
		},
		expect: { dataContains: ['<p></p>'], dataExcludes: ['>x<'] },
	},
	{
		id: 'redo',
		phase: 'P0',
		slice: 'S12',
		title: 'Redo restores undone typing',
		run: async page => {
			await setData(page, '<p></p>');
			await editable(page).click();
			await page.keyboard.type('z');
			await pointerToolbar(page, 'Undo');
			await pointerToolbar(page, 'Redo');
		},
		expect: { dataContains: ['>z<'], domTextContains: ['z'] },
	},

	// ── P1 inline ───────────────────────────────────────────
	{
		id: 'bold',
		phase: 'P1',
		slice: 'S01',
		title: 'Bold wraps selection',
		run: async page => {
			await setData(page, '<p>Word</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerToolbar(page, 'Bold');
		},
		expect: { dataContains: ['<strong>Word</strong>'], domSelectors: [{ selector: 'strong' }] },
	},
	{
		id: 'italic',
		phase: 'P1',
		slice: 'S02',
		title: 'Italic wraps selection',
		run: async page => {
			await setData(page, '<p>Word</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerToolbar(page, 'Italic');
		},
		expect: { dataContains: ['<em>Word</em>'], domSelectors: [{ selector: 'em' }] },
	},
	{
		id: 'underline',
		phase: 'P1',
		slice: 'S03',
		title: 'Underline wraps selection',
		run: async page => {
			await setData(page, '<p>Word</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerToolbar(page, 'Underline');
		},
		expect: { dataContains: ['<u>Word</u>'], domSelectors: [{ selector: 'u' }] },
	},
	{
		id: 'strikethrough',
		phase: 'P1',
		slice: 'S04',
		title: 'Strikethrough wraps selection',
		run: async page => {
			await setData(page, '<p>Word</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerToolbar(page, 'Strikethrough');
		},
		expect: { dataContains: ['<s>Word</s>'], domSelectors: [{ selector: 's' }] },
	},
	{
		id: 'subscript',
		phase: 'P1',
		slice: 'S05',
		title: 'Subscript wraps selection',
		run: async page => {
			await setData(page, '<p>H2O</p>');
			await selectBlockRange(page, 0, 1, 2);
			await pointerToolbar(page, 'Subscript');
		},
		expect: { dataContains: ['<sub>2</sub>'], domSelectors: [{ selector: 'sub' }] },
	},
	{
		id: 'superscript',
		phase: 'P1',
		slice: 'S06',
		title: 'Superscript wraps selection',
		run: async page => {
			await setData(page, '<p>x2</p>');
			await selectBlockRange(page, 0, 1, 2);
			await pointerToolbar(page, 'Superscript');
		},
		expect: { dataContains: ['<sup>2</sup>'], domSelectors: [{ selector: 'sup' }] },
	},
	{
		id: 'code',
		phase: 'P1',
		slice: 'S07',
		title: 'Code wraps selection',
		run: async page => {
			await setData(page, '<p>fn</p>');
			await selectBlockRange(page, 0, 0, 2);
			await pointerToolbar(page, 'Code');
		},
		expect: { dataContains: ['<code>fn</code>'], domSelectors: [{ selector: 'code' }] },
	},
	{
		id: 'font-family',
		phase: 'P1',
		slice: 'S08',
		title: 'Font family applies inline',
		run: async page => {
			await setData(page, '<p>Font</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerSelect(page, 'Font Family', 'Georgia, serif');
		},
		expect: { dataContains: ['font-family: Georgia, serif'] },
	},
	{
		id: 'font-size',
		phase: 'P1',
		slice: 'S08',
		title: 'Font size applies inline',
		run: async page => {
			await setData(page, '<p>Size</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerSelect(page, 'Font Size', '20px');
		},
		expect: { dataContains: ['font-size: 20px'] },
	},
	{
		id: 'font-color',
		phase: 'P1',
		slice: 'S09',
		title: 'Font color applies inline',
		run: async page => {
			await setData(page, '<p>Red</p>');
			await selectBlockRange(page, 0, 0, 3);
			await pointerSelect(page, 'Font Color', '#ff0000');
		},
		expect: { dataContains: ['color: #ff0000'] },
	},
	{
		id: 'font-background',
		phase: 'P1',
		slice: 'S09',
		title: 'Font background applies inline',
		run: async page => {
			await setData(page, '<p>Bg</p>');
			await selectBlockRange(page, 0, 0, 2);
			await pointerSelect(page, 'Background Color', '#ffff00');
		},
		expect: { dataContains: ['background-color: #ffff00'] },
	},
	{
		id: 'highlight',
		phase: 'P1',
		slice: 'S10',
		title: 'Highlight marker applies',
		run: async page => {
			await setData(page, '<p>Hi</p>');
			await selectBlockRange(page, 0, 0, 2);
			await pointerSelect(page, 'Highlight', 'yellowMarker');
		},
		expect: { dataContains: ['ck-highlight-marker-yellow'] },
	},
	{
		id: 'remove-format',
		phase: 'P1',
		slice: 'S11',
		title: 'Remove format strips inline marks',
		run: async page => {
			await setData(page, '<p><strong>B</strong></p>');
			await selectBlockRange(page, 0, 0, 1);
			await pointerToolbar(page, 'Remove format');
		},
		expect: { dataContains: ['<p>B</p>'], dataExcludes: ['<strong>'] },
	},

	// ── P2 block ──────────────────────────────────────────────
	{
		id: 'heading',
		phase: 'P2',
		slice: 'S01',
		title: 'Heading converts block',
		run: async page => {
			await setData(page, '<p>Title</p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerSelect(page, 'Heading', 'heading2');
		},
		expect: { domSelectors: [{ selector: 'h2' }], domTextContains: ['Title'] },
	},
	{
		id: 'block-quote',
		phase: 'P2',
		slice: 'S02',
		title: 'Block quote wraps block',
		run: async page => {
			await setData(page, '<p>Quote</p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerToolbar(page, 'Block quote');
		},
		expect: { domSelectors: [{ selector: 'blockquote' }], domTextContains: ['Quote'] },
	},
	{
		id: 'horizontal-line',
		phase: 'P2',
		slice: 'S03',
		title: 'Horizontal line inserts hr',
		run: async page => {
			await setData(page, '<p>Before</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerToolbar(page, 'Horizontal line');
		},
		expect: { domSelectors: [{ selector: 'hr' }], dataContains: ['<hr>'] },
	},
	{
		id: 'code-block',
		phase: 'P2',
		slice: 'S04',
		title: 'Code block converts paragraph',
		run: async page => {
			await setData(page, '<p>const x = 1;</p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerSelect(page, 'Code block language', 'javascript');
		},
		expect: { domSelectors: [{ selector: 'pre[data-language="javascript"]' }] },
	},
	{
		id: 'alignment',
		phase: 'P2',
		slice: 'S05',
		title: 'Alignment applies to block',
		run: async page => {
			await setData(page, '<p>Align</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Alignment', 'right');
		},
		expect: { dataContains: ['text-align:right'] },
	},
	{
		id: 'indent',
		phase: 'P2',
		slice: 'S06',
		title: 'Increase indent applies margin',
		run: async page => {
			await setData(page, '<p>Indent</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerToolbar(page, 'Increase indent');
		},
		expect: { dataContains: ['margin-left:40px'] },
	},
	{
		id: 'outdent',
		phase: 'P2',
		slice: 'S06',
		title: 'Decrease indent removes margin',
		run: async page => {
			await setData(page, '<p style="margin-left:40px">Out</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerToolbar(page, 'Decrease indent');
		},
		expect: { dataExcludes: ['margin-left:40px'] },
	},
	{
		id: 'line-height',
		phase: 'P2',
		slice: 'S07',
		title: 'Line height applies to block',
		run: async page => {
			await setData(page, '<p>Lines</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Line height', '1.5');
		},
		expect: { dataContains: ['line-height:1.5'] },
	},
	{
		id: 'style',
		phase: 'P2',
		slice: 'S08',
		title: 'Named style class applies',
		run: async page => {
			await setData(page, '<p>Styled</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Style', 'lead');
		},
		expect: { dataContains: ['editor-style-lead'] },
	},

	// ── P3 lists ──────────────────────────────────────────────
	{
		id: 'bulleted-list',
		phase: 'P3',
		slice: 'S01',
		title: 'Bulleted list creates ul',
		run: async page => {
			await setData(page, '<p>Item</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'Bulleted list');
		},
		expect: { dataContains: ['<ul>'], domSelectors: [{ selector: 'ul li' }] },
	},
	{
		id: 'numbered-list',
		phase: 'P3',
		slice: 'S01',
		title: 'Numbered list creates ol',
		run: async page => {
			await setData(page, '<p>Item</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'Numbered list');
		},
		expect: { dataContains: ['<ol>'], domSelectors: [{ selector: 'ol li' }] },
	},
	{
		id: 'todo-list',
		phase: 'P3',
		slice: 'S02',
		title: 'Todo list creates checkbox item',
		run: async page => {
			await setData(page, '<p>Task</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'To-do list');
		},
		expect: { dataContains: ['class="todo-list"'], domSelectors: [{ selector: 'li label' }] },
	},
	{
		id: 'list-style',
		phase: 'P3',
		slice: 'S03',
		title: 'List style marker applies',
		run: async page => {
			await setData(page, '<ol><li>One</li></ol>');
			await setSelectionInListItem(page, 0, 0, 'end');
			await pointerSelect(page, 'List style', 'lower-roman');
		},
		expect: { dataContains: ['list-style-type:lower-roman'] },
	},
	{
		id: 'list-properties',
		phase: 'P3',
		slice: 'S04',
		title: 'List properties start and reversed',
		run: async page => {
			await prepareNumberedListSelection(page);
			await pointerApplyListProperties(page, { start: '3', reversed: true });
		},
		expect: { dataContains: ['start="3"', 'reversed="reversed"'] },
	},
	{
		id: 'legal-list',
		phase: 'P3',
		slice: 'S05',
		title: 'Legal list annotates nested numbering',
		run: async page => {
			await prepareNestedNumberedListSelection(page);
			await pointerToggleLegalList(page);
		},
		expect: {
			domAttributes: [
				{
					selector: 'ol[data-editor-clone-legal-list="true"]',
					attribute: 'data-editor-clone-legal-list',
					value: 'true',
				},
			],
		},
	},

	// ── P4 link ───────────────────────────────────────────────
	{
		id: 'link',
		phase: 'P4',
		slice: 'S01',
		title: 'Manual link inserts anchor',
		run: async page => {
			await setData(page, '<p>Docs</p>');
			await pointerApplyLink(page, 'https://example.test/docs', 0, 0, 4);
		},
		expect: {
			dataContains: ['href="https://example.test/docs"'],
			domSelectors: [{ selector: 'a[href="https://example.test/docs"]' }],
		},
	},
	{
		id: 'bookmark',
		phase: 'P4',
		slice: 'S02',
		title: 'Bookmark inserts named anchor',
		run: async page => {
			await setData(page, '<p>Section</p>');
			await pointerApplyBookmark(page, 'intro', 0, 0);
		},
		expect: { dataContains: ['id="intro"'], domSelectors: [{ selector: 'a#intro' }] },
	},
	{
		id: 'autolink',
		phase: 'P4',
		slice: 'S03',
		title: 'Autolink on typed URL',
		run: async page => {
			await setData(page, '<p>Visit </p>');
			await editable(page).click();
			await page.keyboard.press('End');
			await typeInEditable(page, 'example.com ');
		},
		expect: {
			dataContains: ['href="https://example.com"'],
			domSelectors: [{ selector: 'a[href="https://example.com"]' }],
		},
	},

	// ── P5 table ──────────────────────────────────────────────
	{
		id: 'insert-table',
		phase: 'P5',
		slice: 'S01',
		title: 'Insert 2×2 table',
		run: async page => {
			await setData(page, '<p>Hi</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerToolbar(page, 'Insert 2×2 table');
		},
		expect: {
			domSelectors: [
				{ selector: 'table tr', count: 2 },
				{ selector: 'table td', count: 4 },
			],
			dataContains: ['<table>'],
		},
	},
	{
		id: 'insert-row-below',
		phase: 'P5',
		slice: 'S02',
		title: 'Insert row below',
		run: async page => {
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Insert row below');
		},
		expect: { domSelectors: [{ selector: 'table tr', count: 3 }] },
	},
	{
		id: 'insert-column-right',
		phase: 'P5',
		slice: 'S02',
		title: 'Insert column right',
		run: async page => {
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Insert column right');
		},
		expect: { domSelectors: [{ selector: 'table tr:first-child td', count: 3 }] },
	},
	{
		id: 'delete-row',
		phase: 'P5',
		slice: 'S02',
		title: 'Delete row',
		run: async page => {
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Delete row');
		},
		expect: { domSelectors: [{ selector: 'table tr', count: 1 }] },
	},
	{
		id: 'delete-column',
		phase: 'P5',
		slice: 'S02',
		title: 'Delete column',
		run: async page => {
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Delete column');
		},
		expect: { domSelectors: [{ selector: 'table tr:first-child td', count: 1 }] },
	},
	{
		id: 'merge-cells',
		phase: 'P5',
		slice: 'S03',
		title: 'Merge cells',
		run: async page => {
			await seedSimpleTable(page);
			await selectTableCells(page, 0, 0, 0, 1);
			await pointerToolbar(page, 'Merge cells');
		},
		expect: { dataContains: ['colspan="2"'] },
	},
	{
		id: 'split-cell',
		phase: 'P5',
		slice: 'S03',
		title: 'Split cell',
		run: async page => {
			await seedSimpleTable(page);
			await selectTableCells(page, 0, 0, 0, 1);
			await pointerToolbar(page, 'Merge cells');
			await selectFirstTableCell(page);
			await pointerToolbar(page, 'Split cell');
		},
		expect: { domSelectors: [{ selector: 'table tr:first-child td', count: 2 }] },
	},
	{
		id: 'table-caption',
		phase: 'P5',
		slice: 'S04',
		title: 'Table caption toggle',
		run: async page => {
			await seedSimpleTable(page);
			await pointerApplyTableCaption(page, 'Cap');
		},
		expect: { dataContains: ['<caption>Cap</caption>'], domSelectors: [{ selector: 'table caption' }] },
	},
	{
		id: 'layout-table',
		phase: 'P5',
		slice: 'S05',
		title: 'Layout table preset',
		run: async page => {
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Layout table');
		},
		expect: { dataContains: ['editor-layout-table'] },
	},

	// ── P6 image ──────────────────────────────────────────────
	{
		id: 'insert-image',
		phase: 'P6',
		slice: 'S01',
		title: 'Insert image from URL',
		run: async page => {
			await setData(page, '<p>Before</p>');
			await pointerInsertImage(page, PNG, 'Inserted', 0, 6);
		},
		expect: {
			dataContains: [`src="${PNG}"`],
			domSelectors: [{ selector: 'figure.image img' }],
			domAttributes: [{ selector: 'figure.image img', attribute: 'alt', value: 'Inserted' }],
		},
	},
	{
		id: 'image-alt',
		phase: 'P6',
		slice: 'S02',
		title: 'Image alt dialog',
		run: async page => {
			await seedBlockImage(page, PNG, '');
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageAlt(page, 'Peak');
		},
		expect: {
			dataContains: ['alt="Peak"'],
			domAttributes: [{ selector: 'figure.image img', attribute: 'alt', value: 'Peak' }],
		},
	},
	{
		id: 'image-link',
		phase: 'P6',
		slice: 'S03',
		title: 'Image link dialog',
		run: async page => {
			await seedBlockImage(page, PNG, 'x');
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageLink(page, 'https://example.test/img');
		},
		expect: {
			dataContains: ['href="https://example.test/img"'],
			domSelectors: [{ selector: 'figure.image a[href="https://example.test/img"] img' }],
		},
	},
	{
		id: 'image-caption',
		phase: 'P6',
		slice: 'S04',
		title: 'Image caption toggle',
		run: async page => {
			await seedBlockImage(page, PNG, 'cap');
			await pointerSelectFirstBlockImage(page);
			page.once('dialog', d => d.accept('Quarterly'));
			await pointerToolbar(page, 'Image caption');
		},
		expect: {
			dataContains: ['<figcaption>Quarterly</figcaption>'],
			domSelectors: [{ selector: 'figure.image figcaption' }],
			domTextContains: ['Quarterly'],
		},
	},
	{
		id: 'image-style',
		phase: 'P6',
		slice: 'S05',
		title: 'Image style side preset',
		run: async page => {
			await seedBlockImage(page, PNG, 'styled');
			await pointerSelectFirstBlockImage(page);
			await pointerSelect(page, 'Image style', 'side');
			await refreshCommands(page);
		},
		expect: {
			dataContains: ['image-style-side'],
			domSelectors: [{ selector: 'figure.image.image-style-side' }],
		},
	},
];

/** Pairwise chains across phases (dialog + block + inline combos). */
export const FEATURE_CHAIN_PROBES: readonly FeatureProbe[] = [
	{
		id: 'p4-bookmark-link',
		phase: 'P4',
		slice: 'combo',
		title: 'Bookmark then link to bookmark',
		run: async page => {
			await setData(page, '<p>Section target</p>');
			await pointerApplyBookmark(page, 'intro', 0, 0);
			await pointerLinkToBookmark(page, 'intro', 0, 9, 15);
		},
		expect: { dataContains: ['href="#intro"'], domSelectors: [{ selector: 'a[href="#intro"]' }] },
	},
	{
		id: 'p3-p1-list-bold',
		phase: 'P3+P1',
		slice: 'combo',
		title: 'Numbered list item bold',
		run: async page => {
			await setData(page, '<p>X</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'Numbered list');
			await selectListItemTextRange(page, 0, 0, 0, 1);
			await pointerToolbar(page, 'Bold');
		},
		expect: { dataContains: ['<ol>', '<strong>X</strong>'], domSelectors: [{ selector: 'ol strong' }] },
	},
	{
		id: 'p6-p4-image-link-url',
		phase: 'P6+P4',
		slice: 'combo',
		title: 'Insert image then wrap with link',
		run: async page => {
			await setData(page, '<p>Before</p>');
			await pointerInsertImage(page, PNG, 'Banner', 0, 6);
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageLink(page, 'https://example.test/banner');
		},
		expect: {
			dataContains: ['href="https://example.test/banner"'],
			domSelectors: [{ selector: 'figure.image a img' }],
		},
	},
	{
		id: 'p2-p1-quote-bold',
		phase: 'P2+P1',
		slice: 'combo',
		title: 'Block quote with bold text',
		run: async page => {
			await setData(page, '<p>Quoted</p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerToolbar(page, 'Block quote');
			await selectBlockquoteParagraphRange(page, 0, 6);
			await pointerToolbar(page, 'Bold');
		},
		expect: {
			dataContains: ['<blockquote>', '<strong>Quoted</strong>'],
			domSelectors: [{ selector: 'blockquote strong' }],
		},
	},
	{
		id: 'p5-p1-table-cell-bold',
		phase: 'P5+P1',
		slice: 'combo',
		title: 'Bold inside table cell',
		run: async page => {
			await seedSimpleTable(page);
			await selectFirstTableCellRange(page, 0, 1);
			await pointerToolbar(page, 'Bold');
		},
		expect: { dataContains: ['<strong>A</strong>'], domSelectors: [{ selector: 'table strong' }] },
	},
];

export const FULL_FEATURE_MATRIX: readonly FeatureProbe[] = [...ALL_FEATURE_PROBES, ...FEATURE_CHAIN_PROBES];

/** Base + expanded variant/stack/chain probes (~110+ scenarios). */
export const MEGA_FEATURE_MATRIX: readonly FeatureProbe[] = [...FULL_FEATURE_MATRIX, ...EXPANDED_FEATURE_MATRIX];
