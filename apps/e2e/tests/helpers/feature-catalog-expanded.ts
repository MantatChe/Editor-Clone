// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import {
	editable,
	flushEditorCommands,
	selectBlockRange,
	selectRootChildren,
	setSelectionInBlock,
	setSelectionInListItem,
} from './classic-editor.js';
import type { FeatureProbe } from './feature-catalog.js';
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
	pointerApplyCellProperties,
	pointerApplyImageAlt,
	pointerApplyImageLink,
	pointerApplyLinkAtCurrentSelection,
	pointerApplyListProperties,
	pointerApplyTableColumnResize,
	pointerApplyTableProperties,
	pointerInsertImage,
	pointerSelectFirstBlockImage,
	pointerToggleLegalList,
	prepareNestedNumberedListSelection,
	setData,
} from './toolbar-pointer.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

async function pointerToolbar(page: Page, label: string): Promise<void> {
	await clickPointerCenter(page, page.locator(`button[aria-label="${label}"]`).first());
}

async function pointerSelect(page: Page, label: string, value: string): Promise<void> {
	const select = page.locator(`select[aria-label="${label}"]`).first();
	await select.scrollIntoViewIfNeeded();
	await select.selectOption(value);
}

async function withPromptAnswers(
	page: Page,
	answers: readonly (string | boolean)[],
	action: () => Promise<void>,
): Promise<void> {
	let step = 0;
	const handler = async (dialog: import('@playwright/test').Dialog) => {
		const answer = answers[step++] ?? '';
		if (typeof answer === 'boolean') {
			if (answer) await dialog.accept();
			else await dialog.dismiss();
		} else {
			await dialog.accept(answer);
		}
	};
	page.on('dialog', handler);
	try {
		await action();
	} finally {
		page.off('dialog', handler);
	}
}

async function toggleFormatOff(page: Page, label: string, start: number, end: number): Promise<void> {
	await selectBlockRange(page, 0, start, end);
	await pointerToolbar(page, label);
	await selectBlockRange(page, 0, start, end);
	await pointerToolbar(page, label);
}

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
							getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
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

function variant(
	id: string,
	phase: string,
	slice: string,
	title: string,
	run: FeatureProbe['run'],
	expect: FeatureProbe['expect'],
): FeatureProbe {
	return { id, phase, slice, title, run, expect };
}

function headingVariant(model: string, tag: string): FeatureProbe {
	return variant(
		`heading-${model}`,
		'P2',
		'S01',
		`Heading dropdown sets ${tag}`,
		async page => {
			await setData(page, '<p>Title</p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerSelect(page, 'Heading', model);
		},
		{ domSelectors: [{ selector: tag }], domTextContains: ['Title'] },
	);
}

function alignmentVariant(value: string): FeatureProbe {
	return variant(
		`alignment-${value}`,
		'P2',
		'S05',
		`Alignment ${value}`,
		async page => {
			await setData(page, '<p>Align</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Alignment', value);
		},
		{ dataContains: [`text-align:${value}`] },
	);
}

function fontSizeVariant(size: string): FeatureProbe {
	return variant(
		`font-size-${size.replace('px', '')}`,
		'P1',
		'S08',
		`Font size ${size}`,
		async page => {
			await setData(page, '<p>Size</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerSelect(page, 'Font Size', size);
		},
		{ dataContains: [`font-size: ${size}`] },
	);
}

function listStyleOnBulleted(style: string): FeatureProbe {
	return variant(
		`list-style-ul-${style}`,
		'P3',
		'S03',
		`Bulleted list style ${style}`,
		async page => {
			await setData(page, '<ul><li>One</li></ul>');
			await setSelectionInListItem(page, 0, 0, 'end');
			await pointerSelect(page, 'List style', style);
		},
		{ dataContains: [`list-style-type:${style}`] },
	);
}

function listStyleOnNumbered(style: string): FeatureProbe {
	return variant(
		`list-style-ol-${style}`,
		'P3',
		'S03',
		`Numbered list style ${style}`,
		async page => {
			await setData(page, '<ol><li>One</li></ol>');
			await setSelectionInListItem(page, 0, 0, 'end');
			await pointerSelect(page, 'List style', style);
		},
		{ dataContains: [`list-style-type:${style}`] },
	);
}

function codeBlockLanguage(language: string): FeatureProbe {
	return variant(
		`code-block-${language}`,
		'P2',
		'S04',
		`Code block language ${language}`,
		async page => {
			await setData(page, '<p>snippet</p>');
			await setSelectionInBlock(page, 0, 0);
			await pointerSelect(page, 'Code block language', language);
		},
		{ domSelectors: [{ selector: `pre[data-language="${language}"]` }] },
	);
}

function inlineStack(id: string, labels: readonly string[], tags: readonly string[]): FeatureProbe {
	return variant(
		`inline-stack-${id}`,
		'P1',
		'combo',
		`Inline stack: ${labels.join(' + ')}`,
		async page => {
			await setData(page, '<p>Mix</p>');
			for (const label of labels) {
				await selectBlockRange(page, 0, 0, 3);
				await pointerToolbar(page, label);
			}
		},
		{
			dataContains: tags.map(tag => `<${tag}>`),
			domSelectors: tags.map(tag => ({ selector: tag })),
		},
	);
}

function toggleOff(label: string, word: string, onSelector: string): FeatureProbe {
	const end = word.length;
	return variant(
		`toggle-off-${label.toLowerCase().replace(/\s+/g, '-')}`,
		'P1',
		'toggle',
		`${label} toggles off on second click`,
		async page => {
			await setData(page, `<p>${word}</p>`);
			await toggleFormatOff(page, label, 0, end);
		},
		{ dataExcludes: [onSelector], domSelectors: [{ selector: 'p' }] },
	);
}

export const VARIANT_PROBES: readonly FeatureProbe[] = [
	headingVariant('heading2', 'h2'),
	headingVariant('heading3', 'h3'),
	headingVariant('heading4', 'h4'),
	variant(
		'heading-paragraph-reset',
		'P2',
		'S01',
		'Heading converts back to paragraph',
		async page => {
			await setData(page, '<h2>Title</h2>');
			await setSelectionInBlock(page, 0, 0);
			await pointerSelect(page, 'Heading', 'paragraph');
		},
		{ domSelectors: [{ selector: 'p' }], dataExcludes: ['<h2>'] },
	),
	alignmentVariant('left'),
	alignmentVariant('center'),
	alignmentVariant('justify'),
	fontSizeVariant('12px'),
	fontSizeVariant('16px'),
	fontSizeVariant('28px'),
	variant(
		'font-color-blue',
		'P1',
		'S09',
		'Font color blue',
		async page => {
			await setData(page, '<p>Blue</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerSelect(page, 'Font Color', '#0000ff');
		},
		{ dataContains: ['color: #0000ff'] },
	),
	variant(
		'font-background-pink',
		'P1',
		'S09',
		'Font background pink',
		async page => {
			await setData(page, '<p>Pk</p>');
			await selectBlockRange(page, 0, 0, 2);
			await pointerSelect(page, 'Background Color', '#ffccff');
		},
		{ dataContains: ['background-color: #ffccff'] },
	),
	variant(
		'highlight-green',
		'P1',
		'S10',
		'Green highlight marker',
		async page => {
			await setData(page, '<p>Go</p>');
			await selectBlockRange(page, 0, 0, 2);
			await pointerSelect(page, 'Highlight', 'greenMarker');
		},
		{ dataContains: ['ck-highlight-marker-green'] },
	),
	variant(
		'highlight-pink',
		'P1',
		'S10',
		'Pink highlight marker',
		async page => {
			await setData(page, '<p>Pk</p>');
			await selectBlockRange(page, 0, 0, 2);
			await pointerSelect(page, 'Highlight', 'pinkMarker');
		},
		{ dataContains: ['ck-highlight-marker-pink'] },
	),
	listStyleOnBulleted('disc'),
	listStyleOnBulleted('circle'),
	listStyleOnBulleted('square'),
	listStyleOnNumbered('decimal'),
	listStyleOnNumbered('lower-roman'),
	listStyleOnNumbered('upper-roman'),
	listStyleOnNumbered('lower-latin'),
	listStyleOnNumbered('upper-latin'),
	codeBlockLanguage('plaintext'),
	codeBlockLanguage('typescript'),
	codeBlockLanguage('html'),
	codeBlockLanguage('css'),
	codeBlockLanguage('python'),
	variant(
		'line-height-loose',
		'P2',
		'S07',
		'Line height 2',
		async page => {
			await setData(page, '<p>Loose</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Line height', '2');
		},
		{ dataContains: ['line-height:2'] },
	),
	variant(
		'line-height-default-reset',
		'P2',
		'S07',
		'Line height resets to default',
		async page => {
			await setData(page, '<p style="line-height:1.5">Reset</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Line height', 'default');
		},
		{ dataExcludes: ['line-height:1.5'] },
	),
	variant(
		'style-default-reset',
		'P2',
		'S08',
		'Named style clears lead class',
		async page => {
			await setData(page, '<p class="editor-style-lead">Lead</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerSelect(page, 'Style', 'default');
		},
		{ dataExcludes: ['editor-style-lead'] },
	),
	variant(
		'indent-double',
		'P2',
		'S06',
		'Double indent stacks margin',
		async page => {
			await setData(page, '<p>Deep</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerToolbar(page, 'Increase indent');
			await pointerToolbar(page, 'Increase indent');
		},
		{ dataContains: ['margin-left:80px'] },
	),
	variant(
		'image-style-full',
		'P6',
		'S05',
		'Image style full width preset',
		async page => {
			await seedBlockImage(page, PNG, 'full');
			await pointerSelectFirstBlockImage(page);
			await pointerSelect(page, 'Image style', 'full');
			await refreshCommands(page);
		},
		{ dataContains: ['image-style-full'], domSelectors: [{ selector: 'figure.image.image-style-full' }] },
	),
	variant(
		'table-cell-properties',
		'P5',
		'S04',
		'Cell properties via toolbar panel',
		async page => {
			await seedSimpleTable(page);
			await selectTableCells(page, 0, 0, 0, 0);
			await pointerApplyCellProperties(page, { background: '#ffeeaa', header: true });
		},
		{ dataContains: ['background-color:#ffeeaa'] },
	),
	variant(
		'table-properties-center',
		'P5',
		'S04',
		'Table properties width and alignment',
		async page => {
			await seedSimpleTable(page);
			await pointerApplyTableProperties(page, { width: '100%', alignment: 'center' });
		},
		{ dataContains: ['width:100%'] },
	),
	variant(
		'resize-table-column',
		'P5',
		'S04',
		'Resize column via toolbar panel',
		async page => {
			await seedSimpleTable(page);
			await pointerApplyTableColumnResize(page, '120px');
		},
		{ dataContains: ['width:120px'] },
	),
	variant(
		'merge-2x2-block',
		'P5',
		'S03',
		'Merge 2×2 cell block',
		async page => {
			await seedSimpleTable(page);
			await selectTableCells(page, 0, 0, 1, 1);
			await pointerToolbar(page, 'Merge cells');
		},
		{ dataContains: ['colspan="2"', 'rowspan="2"'] },
	),
	variant(
		'autolink-https',
		'P4',
		'S03',
		'Autolink on typed https URL',
		async page => {
			await setData(page, '<p>See </p>');
			await editable(page).click();
			await page.keyboard.press('End');
			await page.keyboard.type('https://docs.example.test ');
		},
		{
			dataContains: ['href="https://docs.example.test"'],
			domSelectors: [{ selector: 'a[href="https://docs.example.test"]' }],
		},
	),
	variant(
		'typing-undo-chain',
		'P0',
		'S12',
		'Undo chain over multiple keystrokes',
		async page => {
			await setData(page, '<p></p>');
			await editable(page).click();
			await page.keyboard.type('abc');
			await pointerToolbar(page, 'Undo');
			await pointerToolbar(page, 'Undo');
			await pointerToolbar(page, 'Undo');
		},
		{ dataContains: ['<p></p>'], dataExcludes: ['a', 'b', 'c'] },
	),
];

export const INLINE_STACK_PROBES: readonly FeatureProbe[] = [
	inlineStack('bold-italic', ['Bold', 'Italic'], ['strong', 'em']),
	inlineStack('bold-underline', ['Bold', 'Underline'], ['strong', 'u']),
	inlineStack('bold-italic-underline', ['Bold', 'Italic', 'Underline'], ['strong', 'em', 'u']),
	inlineStack('full-quartet', ['Bold', 'Italic', 'Underline', 'Strikethrough'], ['strong', 'em', 'u', 's']),
	variant(
		'inline-stack-code-italic',
		'P1',
		'combo',
		'Code mark survives italic attempt on same range',
		async page => {
			await setData(page, '<p>Mix</p>');
			await selectBlockRange(page, 0, 0, 3);
			await pointerToolbar(page, 'Code');
			await selectBlockRange(page, 0, 0, 3);
			await pointerToolbar(page, 'Italic');
		},
		{ domSelectors: [{ selector: 'code' }], dataContains: ['<code>'] },
	),
];

export const TOGGLE_PROBES: readonly FeatureProbe[] = [
	toggleOff('Bold', 'Bold', '<strong>'),
	toggleOff('Italic', 'Ital', '<em>'),
	toggleOff('Underline', 'Line', '<u>'),
	toggleOff('Strikethrough', 'Strike', '<s>'),
	toggleOff('Code', 'code', '<code>'),
	variant(
		'bulleted-list-toggle-off',
		'P3',
		'S01',
		'Bulleted list toggles back to paragraph',
		async page => {
			await setData(page, '<p>Item</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'Bulleted list');
			await pointerToolbar(page, 'Bulleted list');
		},
		{ dataExcludes: ['<ul>'], domSelectors: [{ selector: 'p' }] },
	),
	variant(
		'numbered-list-toggle-off',
		'P3',
		'S01',
		'Numbered list toggles back to paragraph',
		async page => {
			await setData(page, '<p>Item</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'Numbered list');
			await pointerToolbar(page, 'Numbered list');
		},
		{ dataExcludes: ['<ol>'], domSelectors: [{ selector: 'p' }] },
	),
];

export const EXTENDED_CHAIN_PROBES: readonly FeatureProbe[] = [
	variant(
		'p1-p3-bulleted-bold',
		'P3+P1',
		'combo',
		'Bulleted list item italic',
		async page => {
			await setData(page, '<p>Y</p>');
			await selectRootChildren(page, 0, 1);
			await pointerToolbar(page, 'Bulleted list');
			await selectListItemTextRange(page, 0, 0, 0, 1);
			await pointerToolbar(page, 'Italic');
		},
		{ dataContains: ['<ul>', '<em>Y</em>'], domSelectors: [{ selector: 'ul em' }] },
	),
	variant(
		'p5-p1-table-cell-italic',
		'P5+P1',
		'combo',
		'Italic inside table cell',
		async page => {
			await seedSimpleTable(page);
			await selectFirstTableCellRange(page, 0, 1);
			await pointerToolbar(page, 'Italic');
		},
		{ dataContains: ['<em>A</em>'], domSelectors: [{ selector: 'table em' }] },
	),
	variant(
		'p2-p1-hr-then-bold',
		'P2+P1',
		'combo',
		'Bold text before horizontal line block',
		async page => {
			await setData(page, '<p>After</p>');
			await setSelectionInBlock(page, 0, 'end');
			await pointerToolbar(page, 'Horizontal line');
			await selectBlockRange(page, 0, 0, 5);
			await pointerToolbar(page, 'Bold');
		},
		{
			dataContains: ['<hr>', '<strong>After</strong>'],
			domSelectors: [{ selector: 'hr' }, { selector: 'strong' }],
		},
	),
	variant(
		'p3-p4-list-link',
		'P3+P4',
		'combo',
		'Link inside numbered list item',
		async page => {
			await setData(page, '<ol><li>Docs</li></ol>');
			await selectListItemTextRange(page, 0, 0, 0, 4);
			await pointerApplyLinkAtCurrentSelection(page, 'https://example.test/list');
		},
		{
			dataContains: ['href="https://example.test/list"'],
			domSelectors: [{ selector: 'ol a[href="https://example.test/list"]' }],
		},
	),
	variant(
		'p6-caption-style-link',
		'P6',
		'combo',
		'Image caption style and link stack',
		async page => {
			await seedBlockImage(page, PNG, 'stack');
			await pointerSelectFirstBlockImage(page);
			await withPromptAnswers(page, ['Figure 1'], async () => {
				await pointerToolbar(page, 'Image caption');
			});
			await refreshCommands(page);
			await pointerSelectFirstBlockImage(page);
			await pointerSelect(page, 'Image style', 'side');
			await refreshCommands(page);
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageLink(page, 'https://example.test/fig');
		},
		{
			dataContains: ['Figure 1', 'image-style-side', 'href="https://example.test/fig"'],
			domSelectors: [{ selector: 'figure.image.image-style-side figcaption' }],
		},
	),
	variant(
		'p5-row-col-chain',
		'P5',
		'combo',
		'Insert row and column in one table session',
		async page => {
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
	variant(
		'p3-legal-list-properties-start5',
		'P3',
		'combo',
		'Legal list with custom start',
		async page => {
			await prepareNestedNumberedListSelection(page);
			await pointerApplyListProperties(page, { start: '5', reversed: false });
			await pointerToggleLegalList(page);
		},
		{
			dataContains: ['start="5"'],
			domAttributes: [{ selector: 'ol', attribute: 'data-editor-clone-legal-list', value: 'true' }],
		},
	),
	variant(
		'p1-font-stack',
		'P1',
		'combo',
		'Font family size and color stack',
		async page => {
			await setData(page, '<p>Rich</p>');
			await selectBlockRange(page, 0, 0, 4);
			await pointerSelect(page, 'Font Family', 'Georgia, serif');
			await flushEditorCommands(page);
			await selectBlockRange(page, 0, 0, 4);
			await pointerSelect(page, 'Font Size', '28px');
			await flushEditorCommands(page);
			await selectBlockRange(page, 0, 0, 4);
			await pointerSelect(page, 'Font Color', '#ff0000');
		},
		{
			dataContains: ['font-family: Georgia, serif', 'font-size: 28px', 'color: #ff0000'],
		},
	),
	variant(
		'p2-heading-in-quote',
		'P2',
		'combo',
		'Heading inside block quote',
		async page => {
			await setData(page, '<blockquote><p>Line</p></blockquote>');
			await page.evaluate(() => {
				type W = {
					createPositionAt: (target: unknown, offset: number | 'end') => unknown;
					setSelection: (position: unknown) => void;
				};
				const editor = (
					window as Window & {
						editor: {
							model: {
								change: (fn: (writer: W) => void) => void;
								getRoot: (name: string) => {
									getChild: (index: number) => { getChild: (index: number) => unknown };
								};
							};
							editing: { forceRender: () => void };
						};
					}
				).editor;
				editor.model.change(writer => {
					const blockquote = editor.model.getRoot('main')!.getChild(0);
					const paragraph = blockquote.getChild(0);
					writer.setSelection(writer.createPositionAt(paragraph, 0));
				});
				editor.editing.forceRender();
			});
			await pointerSelect(page, 'Heading', 'heading3');
		},
		{ domSelectors: [{ selector: 'blockquote h3' }], domTextContains: ['Line'] },
	),
	variant(
		'p6-insert-alt-immediate',
		'P6',
		'combo',
		'Insert image with alt then update alt',
		async page => {
			await setData(page, '<p>Go</p>');
			await pointerInsertImage(page, PNG, 'First', 0, 2);
			await pointerSelectFirstBlockImage(page);
			await pointerApplyImageAlt(page, 'Second');
		},
		{
			dataContains: ['alt="Second"'],
			domAttributes: [{ selector: 'figure.image img', attribute: 'alt', value: 'Second' }],
		},
	),
	variant(
		'p5-delete-row-then-column',
		'P5',
		'combo',
		'Delete row then column shrinks table',
		async page => {
			await seedSimpleTable(page);
			await pointerToolbar(page, 'Delete row');
			await selectFirstTableCell(page);
			await pointerToolbar(page, 'Delete column');
		},
		{
			domSelectors: [
				{ selector: 'table tr', count: 1 },
				{ selector: 'table td', count: 1 },
			],
		},
	),
];

export const EXPANDED_FEATURE_MATRIX: readonly FeatureProbe[] = [
	...VARIANT_PROBES,
	...INLINE_STACK_PROBES,
	...TOGGLE_PROBES,
	...EXTENDED_CHAIN_PROBES,
];
