// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import {
	CLASSIC_DEMO,
	dragResizeHandle,
	editable,
	flushEditorCommands,
	selectBlockRange,
	selectRootChildren,
	setSelectionInBlock,
	setSelectionInListItem,
} from './classic-editor.js';
import type { FeatureProbe } from './feature-catalog.js';
import { seedSimpleTable, selectFirstTableCell } from './table-context.js';
import {
	clickPointerCenter,
	pointerApplyBookmark,
	pointerApplyImageAlt,
	pointerApplyImageLink,
	pointerApplyLink,
	pointerApplyListProperties,
	pointerApplyTableCaption,
	pointerInsertImage,
	pointerLinkToBookmark,
	pointerSelectFirstBlockImage,
	pointerToggleLegalList,
	editorToolbar,
	setData,
} from './toolbar-pointer.js';

export const SMOKE_POINTER_ROUNDS = Number(process.env.SMOKE_POINTER_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10);

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

async function pointerToolbar(page: Page, label: string): Promise<void> {
	await clickPointerCenter(page, editorToolbar(page).locator(`button[aria-label="${label}"]`));
}

async function pointerSelect(page: Page, label: string, value: string): Promise<void> {
	const select = page.locator(`select[aria-label="${label}"]`).first();
	await select.scrollIntoViewIfNeeded();
	await select.selectOption(value);
	await flushEditorCommands(page);
}

function smoke(
	id: string,
	phase: string,
	title: string,
	run: FeatureProbe['run'],
	expect: FeatureProbe['expect'],
): FeatureProbe {
	return { id, phase, slice: 'smoke-pointer', title, run, expect };
}

export const SMOKE_POINTER_PROBES: readonly FeatureProbe[] = [
	smoke(
		'p1-independent-ranges',
		'P1',
		'Independent bold italic underline ranges',
		async page => {
			await setData(page, '<p>ABCDEF</p>');
			for (const [start, end, label] of [
				[0, 2, 'Bold'],
				[2, 4, 'Italic'],
				[4, 6, 'Underline'],
			] as const) {
				await selectBlockRange(page, 0, start, end);
				await pointerToolbar(page, label);
			}
		},
		{
			dataContains: ['<strong>AB</strong>', '<em>CD</em>', '<u>EF</u>'],
		},
	),
	smoke(
		'p1-font-color-stack',
		'P1',
		'Subscript font color and highlight compose',
		async page => {
			await setData(page, '<p>H2O RGB</p>');
			await selectBlockRange(page, 0, 1, 2);
			await pointerToolbar(page, 'Subscript');
			await selectBlockRange(page, 0, 0, 1);
			await pointerSelect(page, 'Font Family', 'Georgia, serif');
			await selectBlockRange(page, 0, 4, 5);
			await pointerSelect(page, 'Font Color', '#ff0000');
			await selectBlockRange(page, 0, 6, 7);
			await pointerSelect(page, 'Highlight', 'yellowMarker');
		},
		{
			dataContains: [
				'<sub>2</sub>',
				'font-family: Georgia, serif',
				'color: #ff0000',
				'ck-highlight-marker-yellow',
			],
		},
	),
	smoke(
		'p2-block-trio',
		'P2',
		'Heading blockquote and horizontal line on separate blocks',
		async page => {
			await setData(page, '<p>Title</p><p>Quote</p><p>After</p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerSelect(page, 'Heading', 'heading2');
			await setSelectionInBlock(page, 1, 0);
			await pointerToolbar(page, 'Block quote');
			await setSelectionInBlock(page, 2, 'end');
			await pointerToolbar(page, 'Horizontal line');
		},
		{
			domSelectors: [{ selector: 'h2' }, { selector: 'blockquote' }, { selector: 'hr' }],
			domTextContains: ['Title', 'Quote'],
		},
	),
	smoke(
		'p2-block-style-stack',
		'P2',
		'Alignment indent line-height and style compose',
		async page => {
			await setData(page, '<p>Block style</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Alignment', 'right');
			await pointerToolbar(page, 'Increase indent');
			await pointerSelect(page, 'Line height', '1.5');
			await pointerSelect(page, 'Style', 'lead');
		},
		{
			dataContains: ['text-align:right', 'margin-left:40px', 'line-height:1.5', 'editor-style-lead'],
		},
	),
	smoke(
		'p2-code-block-js',
		'P2',
		'Code block JavaScript conversion',
		async page => {
			await setData(page, '<p>const value = "x";</p>');
			await pointerSelect(page, 'Code block language', 'javascript');
		},
		{
			dataContains: ['language-javascript'],
			domSelectors: [{ selector: 'pre[data-language="javascript"]' }],
		},
	),
	smoke(
		'p3-list-style-properties',
		'P3',
		'List style and properties via pointer',
		async page => {
			await setData(page, '<ol><li>One</li><li>Two</li></ol>');
			await setSelectionInListItem(page, 0, 0, 'end');
			await pointerSelect(page, 'List style', 'lower-roman');
			await setSelectionInListItem(page, 0, 0, 'end');
			await pointerApplyListProperties(page, { start: '4', reversed: true });
		},
		{
			dataContains: ['list-style-type:lower-roman', 'start="4"', 'reversed="reversed"'],
		},
	),
	smoke(
		'p3-todo-checkbox',
		'P3',
		'Todo checkbox toggles checked state',
		async page => {
			await setData(page, '<p>Task</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'To-do list');
			await editable(page)
				.locator('li label')
				.click({ position: { x: 6, y: 6 } });
		},
		{
			dataContains: ['class="todo-list"', 'checked="checked"'],
			domSelectors: [{ selector: 'li label' }],
		},
	),
	smoke(
		'p3-legal-nested',
		'P3',
		'Legal list annotates nested numbering',
		async page => {
			await setData(page, '<ol start="2"><li>A<ol><li>B<ol><li>C</li></ol></li></ol></li></ol>');
			await setSelectionInListItem(page, 0, 0, 0);
			await pointerToggleLegalList(page);
		},
		{
			domAttributes: [{ selector: 'ol', attribute: 'data-editor-clone-legal-list', value: 'true' }],
		},
	),
	smoke(
		'p4-bookmark-link',
		'P4',
		'Bookmark target linked from selected text',
		async page => {
			await setData(page, '<p>Section target</p>');
			await pointerApplyBookmark(page, 'intro', 0, 0);
			await pointerLinkToBookmark(page, 'intro', 0, 9, 15);
		},
		{
			dataContains: ['<a id="intro"', '<a href="#intro">target</a>'],
		},
	),
	smoke(
		'p4-link-unlink',
		'P4',
		'Manual link then programmatic unlink',
		async page => {
			await setData(page, '<p>Open docs now</p>');
			await pointerApplyLink(page, 'https://example.test/docs', 0, 5, 9);
			await selectBlockRange(page, 0, 5, 9);
			await page.evaluate(() =>
				(window as Window & { editor: { execute: (name: string) => void } }).editor.execute('unlink'),
			);
		},
		{
			dataContains: ['<p>Open docs now</p>'],
			dataExcludes: ['href="https://example.test/docs"'],
		},
	),
	smoke(
		'p5-insert-and-mutate',
		'P5',
		'Insert table then row and column via pointer',
		async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerToolbar(page, 'Insert 2×2 table');
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Insert row below');
			await selectFirstTableCell(page);
			await pointerToolbar(page, 'Insert column right');
		},
		{
			domSelectors: [
				{ selector: 'table tr', count: 3 },
				{ selector: 'table tr:first-child td', count: 3 },
			],
		},
	),
	smoke(
		'p5-layout-caption-pointer',
		'P5',
		'Layout table and caption via pointer',
		async page => {
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Layout table');
			await pointerApplyTableCaption(page, 'Cap');
		},
		{
			dataContains: ['editor-layout-table', '<caption>Cap</caption>'],
		},
	),
	smoke(
		'p6-insert-image',
		'P6',
		'Insert image URL via pointer dialog',
		async page => {
			await setData(page, '<p>Before</p>');
			await pointerInsertImage(page, PNG, '', 0, 6);
		},
		{
			dataContains: [`src="${PNG}"`],
			domSelectors: [{ selector: 'figure.image[data-editor-clone-widget="true"] img' }],
		},
	),
	smoke(
		'p6-image-caption-alt-link-style',
		'P6',
		'Image caption alt link and style via pointer',
		async page => {
			await setData(page, `<figure class="image"><img src="${PNG}" alt="banner"></figure>`);
			await pointerSelectFirstBlockImage(page);
			page.once('dialog', d => d.accept('Quarterly plan'));
			await pointerToolbar(page, 'Image caption');
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageAlt(page, 'Mountain peak');
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageLink(page, 'https://example.com/banner');
			await pointerSelectFirstBlockImage(page);
			await pointerSelect(page, 'Image style', 'side');
			await flushEditorCommands(page);
		},
		{
			dataContains: [
				'Quarterly plan',
				'alt="Mountain peak"',
				'href="https://example.com/banner"',
				'image-style-side',
			],
		},
	),
	smoke(
		'p6-resize-undo',
		'P6',
		'Resize handle drag and undo restores width',
		async page => {
			await setData(page, `<figure class="image"><img src="${PNG}" style="width:120px" alt="resize"></figure>`);
			await editable(page).locator('figure.image').click();
			await flushEditorCommands(page);
			await dragResizeHandle(page, 'se', 40);
			await flushEditorCommands(page);
			await pointerToolbar(page, 'Undo');
			await flushEditorCommands(page);
		},
		{
			dataContains: ['width:120px'],
		},
	),
	smoke(
		'p6-upload-probe',
		'P6',
		'Upload adapter probe resolves pasted file',
		async page => {
			await page.goto(`${CLASSIC_DEMO}?uploadProbe=1`);
			await page.waitForFunction(() => {
				const editor = (window as Window & { editor?: unknown }).editor;
				return !!editor && typeof (editor as { setData?: unknown }).setData === 'function';
			});
			await setData(page, '<p></p>');
			const base64 = PNG.split(',')[1];
			if (!base64) throw new Error('PNG fixture must include a base64 payload.');
			await page.evaluate(async base64 => {
				const root = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
				const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
				const transfer = new DataTransfer();
				transfer.items.add(new File([bytes], 'pixel.png', { type: 'image/png' }));
				root.dispatchEvent(
					new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
				);
			}, base64);
		},
		{
			domSelectors: [{ selector: 'figure.image img[alt="probe upload"]' }],
			dataExcludes: ['data-editor-clone-upload'],
		},
	),
	smoke(
		'p6-optimizer-crop',
		'P6',
		'Image optimizer crop via pointer',
		async page => {
			await page.goto(`${CLASSIC_DEMO}?optimizerProbe=1`);
			await page.waitForFunction(() => {
				const editor = (window as Window & { editor?: unknown }).editor;
				return !!editor && typeof (editor as { setData?: unknown }).setData === 'function';
			});
			await setData(page, `<figure class="image"><img src="${PNG}" alt="optim"></figure>`);
			await editable(page).locator('figure.image').click();
			await flushEditorCommands(page);
			await clickPointerCenter(
				page,
				editorToolbar(page).locator('.ck-image-optimizer-dialog > button[aria-label="Image optimizer"]'),
			);
			await clickPointerCenter(
				page,
				page.locator('[data-editor-clone-image-optimizer-panel]:not([hidden]) button[aria-label="Crop image"]'),
			);
			await page.waitForFunction(() =>
				(window as Window & { editor: { getData: () => string } }).editor
					.getData()
					.includes('https://example.com/images/probe-cropped.png'),
			);
		},
		{
			dataContains: ['https://example.com/images/probe-cropped.png'],
		},
	),
	smoke(
		'p0-dom-selection-bold',
		'P0',
		'Native DOM selection reaches model and bold wraps it',
		async page => {
			await setData(page, '<p>Native</p>');
			const editableEl = editable(page);
			await editableEl.click();
			await page.keyboard.press('Home');
			await page.keyboard.down('Shift');
			for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
			await page.keyboard.up('Shift');
			await pointerToolbar(page, 'Bold');
		},
		{
			dataContains: ['<strong>Native</strong>'],
			domSelectors: [{ selector: 'strong' }],
		},
	),
	smoke(
		'p0-keyboard-enter-split',
		'P0',
		'Enter splits paragraph and typing continues',
		async page => {
			await setData(page, '<p>Line</p>');
			await editable(page).click();
			await page.keyboard.press('End');
			await page.keyboard.press('Enter');
			await page.keyboard.type('Two');
		},
		{
			domSelectors: [{ selector: 'p', count: 2 }],
			domTextContains: ['Line', 'Two'],
		},
	),
	smoke(
		'p0-multi-undo-stack',
		'P0',
		'Multiple undo steps drain typed content',
		async page => {
			await setData(page, '<p></p>');
			await editable(page).click();
			await page.keyboard.type('abc');
			await pointerToolbar(page, 'Undo');
			await pointerToolbar(page, 'Undo');
			await pointerToolbar(page, 'Undo');
		},
		{
			dataContains: ['<p></p>'],
			dataExcludes: ['>a<', '>b<', '>c<'],
		},
	),
];
