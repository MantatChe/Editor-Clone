// SPDX-License-Identifier: MIT

import { expect, test, type Page } from '@playwright/test';
import {
	EDITABLE_SELECTOR,
	editable,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	insertMediaEmbed,
	pasteHtml,
	selectMediaEmbedInModel,
	setSelectionInListItem,
	selectTextInBlock,
	setData,
	setSelectionInBlock,
	setSelectionInTableCellParagraph,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';
import {
	assertEditableVisualStableAfterRemount,
	assertElementInside,
	assertInlineWysiwygStyle,
	assertMediaEmbedModelWidth,
	assertMediaEmbedWidthNear,
	assertModelInvariants,
} from './helpers/oracles.js';
import { selectTableCells } from './helpers/table-context.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAWElEQVR42u3PQQ0AIBDAMMC/58MCP7KkVbDXdrszp04C+DPgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHg+SUwATzNImtWAAAAAElFTkSuQmCC';

const FIRST_CELL = `${EDITABLE_SELECTOR} table tr:first-of-type > *:first-child`;
const SECOND_CELL = `${EDITABLE_SELECTOR} table tr:first-of-type > *:nth-child(2)`;
const WEBSITE_COPY_HTML = `
	<p>Alpha Beta Gamma Delta from a copied web page. Reference <a href="https://example.com/spec">spec link</a>
	and chemistry H2O plus x2 power. <span onclick="window.__editorBadClick = true">Unsafe handler should become harmless text</span>
	<a href="javascript:alert('bad')">blocked bad link</a></p>
	<script>window.__editorBadScript = true</script>
	<figure class="image"><img src="${PNG}" alt="Pasted website chart"></figure>
`;

type ConsoleIssue = {
	readonly type: 'console' | 'pageerror';
	readonly message: string;
};

function collectConsoleIssues(page: Page): ConsoleIssue[] {
	const issues: ConsoleIssue[] = [];
	page.on('console', message => {
		if (message.type() === 'error') issues.push({ type: 'console', message: message.text() });
	});
	page.on('pageerror', error => issues.push({ type: 'pageerror', message: error.message }));
	return issues;
}

function expectNoConsoleIssues(issues: readonly ConsoleIssue[]): void {
	expect(issues, issues.map(issue => `${issue.type}: ${issue.message}`).join('\n')).toEqual([]);
}

async function executeFormattingCommand(page: Page, command: string, payload?: unknown): Promise<void> {
	await executeEditor(page, command, payload);
	await assertModelInvariants(page);
}

async function setSelectionAtEndOfFirstTableCell(page: Page): Promise<void> {
	await page.evaluate(() => {
		type ModelNode = {
			readonly data?: string;
			readonly name?: string;
			readonly maxOffset?: number;
			getChild?: (index: number) => ModelNode | null;
			getChildren?: () => Iterable<ModelNode>;
		};
		type Writer = {
			createPositionAt: (target: unknown, offset: number | 'end') => unknown;
			setSelection: (position: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					model: {
						change: (fn: (writer: Writer) => void) => void;
						getRoot: (name: string) => { getChildren: () => Iterable<ModelNode> };
					};
					editing: { forceRender: () => void };
				};
			}
		).editor;
		const root = editor.model.getRoot('main');
		const table = [...root.getChildren()].find(child => child.name === 'table');
		const cell = table?.getChild?.(0)?.getChild?.(0);
		if (!cell) throw new Error('first table cell not found');
		const textBlocks: ModelNode[] = [];
		const visit = (node: ModelNode): void => {
			if (
				node.name === 'paragraph' ||
				node.name === 'heading1' ||
				node.name === 'heading2' ||
				node.name === 'heading3'
			) {
				textBlocks.push(node);
				return;
			}
			for (const child of node.getChildren?.() ?? []) visit(child);
		};
		visit(cell);
		const target = textBlocks.at(-1) ?? cell;
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(target, 'end'));
		});
		editor.editing.forceRender();
	});
	await flushEditorCommands(page);
}

async function selectTextInFirstTableCell(page: Page, needle: string, occurrence = 0): Promise<void> {
	await page.evaluate(
		([targetText, targetOccurrence]) => {
			type ModelNode = {
				readonly data?: string;
				readonly name?: string;
				readonly offsetSize?: number;
				readonly maxOffset?: number;
				getChild?: (index: number) => ModelNode | null;
				getChildren?: () => Iterable<ModelNode>;
			};
			type Writer = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: {
							change: (fn: (writer: Writer) => void) => void;
							getRoot: (name: string) => { getChildren: () => Iterable<ModelNode> };
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			const root = editor.model.getRoot('main');
			const table = [...root.getChildren()].find(child => child.name === 'table');
			const cell = table?.getChild?.(0)?.getChild?.(0);
			if (!cell) throw new Error('first table cell not found');

			let seen = 0;
			let selected: {
				readonly block: ModelNode;
				readonly start: number;
				readonly end: number;
			} | null = null;

			const searchBlock = (block: ModelNode): void => {
				if (selected) return;
				let blockOffset = 0;
				const visit = (node: ModelNode): void => {
					if (selected) return;
					if (typeof node.data === 'string') {
						let searchFrom = 0;
						while (true) {
							const index = node.data.indexOf(targetText as string, searchFrom);
							if (index === -1) break;
							if (seen === targetOccurrence) {
								selected = {
									block,
									start: blockOffset + index,
									end: blockOffset + index + (targetText as string).length,
								};
								return;
							}
							seen += 1;
							searchFrom = index + Math.max((targetText as string).length, 1);
						}
						blockOffset += node.offsetSize ?? node.data.length;
						return;
					}
					if (node.getChildren) {
						for (const child of node.getChildren()) visit(child);
					} else {
						blockOffset += node.offsetSize ?? 0;
					}
				};
				visit(block);
			};

			const visitCell = (node: ModelNode): void => {
				if (selected) return;
				if (
					node.name === 'paragraph' ||
					node.name === 'heading1' ||
					node.name === 'heading2' ||
					node.name === 'heading3'
				) {
					searchBlock(node);
					return;
				}
				for (const child of node.getChildren?.() ?? []) visitCell(child);
			};
			visitCell(cell);
			if (!selected) {
				throw new Error(`Text ${JSON.stringify(targetText)} occurrence ${targetOccurrence} was not found`);
			}

			editor.ui.view.editableView.element.focus();
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(selected!.block, selected!.start),
						writer.createPositionAt(selected!.block, selected!.end),
					),
				);
			});
			editor.editing.forceRender();
		},
		[needle, occurrence] as [string, number],
	);
	await flushEditorCommands(page);
}

async function dropHtmlIntoFirstTableCell(page: Page, html: string): Promise<void> {
	await setSelectionAtEndOfFirstTableCell(page);
	await page.evaluate(htmlContent => {
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					editing: { forceRender: () => void };
				};
			}
		).editor;
		const editableEl = editor.ui.view.editableView.element;
		editableEl.focus();
		const transfer = new DataTransfer();
		transfer.setData('text/html', htmlContent);
		transfer.setData('text/plain', htmlContent.replace(/<[^>]+>/g, ''));
		editableEl.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
		editor.editing.forceRender();
	}, html);
	await flushEditorCommands(page);
}

async function selectFirstBlockImage(page: Page): Promise<void> {
	await page.evaluate(() => {
		type ModelNode = {
			readonly name?: string;
			getChildren?: () => Iterable<ModelNode>;
		};
		type Writer = {
			createRangeOn: (target: unknown) => unknown;
			setSelection: (range: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					model: {
						change: (fn: (writer: Writer) => void) => void;
						getRoot: (name: string) => { getChildren: () => Iterable<ModelNode> };
					};
					editing: { forceRender: () => void };
				};
			}
		).editor;
		const image = [...editor.model.getRoot('main').getChildren()].find(child => child.name === 'image');
		if (!image) throw new Error('block image not found');
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		editor.editing.forceRender();
	});
	await flushEditorCommands(page);
}

async function readEditableInventory(page: Page): Promise<{
	readonly tables: number;
	readonly images: number;
	readonly links: number;
	readonly firstCellText: string;
}> {
	return editable(page).evaluate(root => ({
		tables: root.querySelectorAll('table').length,
		images: root.querySelectorAll('img').length,
		links: root.querySelectorAll('a[href]').length,
		firstCellText: root.querySelector('table tr:first-of-type > :is(td, th):first-of-type')?.textContent ?? '',
	}));
}

async function toggleCurrentTodoItemWithKeyboard(page: Page): Promise<void> {
	await page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					editing: {
						forceRender: () => void;
						view: { fire: (eventName: string, event: KeyboardEvent) => void };
					};
				};
			}
		).editor;
		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }),
		);
		editor.editing.forceRender();
	});
	await flushEditorCommands(page);
	await assertModelInvariants(page);
}

async function countSelectedCellsInFirstTable(page: Page): Promise<number> {
	return page.evaluate(rootSelector => {
		const root = document.querySelector(rootSelector);
		const table = root?.querySelector('table');
		if (!(table instanceof HTMLTableElement)) return 0;
		return [...table.querySelectorAll('.editor-table-cell-selected')].filter(cell => cell.closest('table') === table)
			.length;
	}, EDITABLE_SELECTOR);
}

test.describe('WYSIWYG visual oracle gate', () => {
	test.use({ viewport: { width: 980, height: 720 } });

	test('complex table paste, drag-drop image, inline styling, sub/sup and reload stay visually true', async ({
		page,
	}) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			'<table><tr><td><p><strong>Seed bold</strong> workspace text.</p></td><td><p>Review cell</p></td></tr></table>',
		);
		await assertModelInvariants(page);

		await setSelectionAtEndOfFirstTableCell(page);
		await pasteHtml(page, WEBSITE_COPY_HTML);
		await dropHtmlIntoFirstTableCell(
			page,
			`<figure class="image"><img src="${PNG}" alt="Dropped diagram from website"></figure>`,
		);

		await selectTextInFirstTableCell(page, 'Beta Gamma');
		await executeFormattingCommand(page, 'italic');
		await selectTextInFirstTableCell(page, 'Beta Gamma');
		await executeFormattingCommand(page, 'highlight', { value: 'yellowMarker' });
		await selectTextInFirstTableCell(page, '2', 0);
		await executeFormattingCommand(page, 'subscript');
		await selectTextInFirstTableCell(page, '2', 1);
		await executeFormattingCommand(page, 'superscript');

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		await expect(editable(page).locator('table')).toHaveCount(1);
		await expect(editable(page).locator('img')).toHaveCount(2);
		await expect(editable(page).locator('a[href="https://example.com/spec"]')).toHaveCount(1);

		const html = await getData(page);
		expect(html).toContain('<table>');
		expect(html).toContain('<strong>Seed bold</strong>');
		expect(html).toMatch(/<em[^>]*>Beta Gamma<\/em>|<em[^>]*><span[^>]*>Beta Gamma<\/span><\/em>/);
		expect(html).toContain('ck-highlight-marker-yellow');
		expect(html).toContain('alt="Dropped diagram from website"');
		expect(html).toMatch(/H<sub>2<\/sub>O/);
		expect(html).toMatch(/x<sup>2<\/sup>/);
		expect(html).not.toMatch(/<script|javascript:|onerror|onclick|__editorBad/);

		const inventory = await readEditableInventory(page);
		expect(inventory).toMatchObject({ tables: 1, images: 2, links: 1 });
		expect(inventory.firstCellText).toContain('Beta Gamma');
		expect(inventory.firstCellText).toContain('H2O');
		expect(inventory.firstCellText).toContain('x2');

		await assertInlineWysiwygStyle(page, `${FIRST_CELL} strong`, {
			text: 'Seed bold',
			tagName: 'strong',
			fontWeightAtLeast: 600,
			minWidth: 1,
			minHeight: 1,
		});
		await assertInlineWysiwygStyle(page, `${FIRST_CELL} em`, {
			text: 'Beta Gamma',
			tagName: 'em',
			fontStyle: 'italic',
			minWidth: 1,
			minHeight: 1,
		});
		await assertInlineWysiwygStyle(page, `${FIRST_CELL} .ck-highlight-marker-yellow`, {
			text: 'Beta Gamma',
			backgroundMustBeVisible: true,
			minWidth: 1,
			minHeight: 1,
		});
		await assertInlineWysiwygStyle(page, `${FIRST_CELL} sub`, {
			text: '2',
			tagName: 'sub',
			verticalAlign: /sub|baseline/,
			minWidth: 1,
			minHeight: 1,
		});
		await assertInlineWysiwygStyle(page, `${FIRST_CELL} sup`, {
			text: '2',
			tagName: 'sup',
			verticalAlign: /super|baseline/,
			minWidth: 1,
			minHeight: 1,
		});
		await assertElementInside(page, `${FIRST_CELL} img[alt="Dropped diagram from website"]`, FIRST_CELL, 2);

		const beforeUndo = await getData(page);
		await executeEditor(page, 'undo');
		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		const afterUndo = await getData(page);
		expect(afterUndo, 'undo must change the last formatting snapshot').not.toBe(beforeUndo);
		await executeEditor(page, 'redo');
		await assertModelInvariants(page);
		expect(await getData(page), 'redo should restore the pre-undo snapshot').toBe(beforeUndo);

		await assertEditableVisualStableAfterRemount(page);
		expect(await readEditableInventory(page)).toMatchObject({ tables: 1, images: 2, links: 1 });
		expectNoConsoleIssues(consoleIssues);
	});

	test('table commands, list content, links, font colors and caption survive visual reload', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			[
				'<p>Report anchor target and plain text before the matrix.</p>',
				'<ul><li><strong>Open task</strong> with details</li><li>Second task with <em>emphasis</em></li></ul>',
				'<table><tr><td><p>Metric A</p></td><td><p>42</p></td></tr><tr><td><p>Metric B</p></td><td><p>84</p></td></tr></table>',
				'<p>Trailing paragraph after table.</p>',
			].join(''),
		);
		await assertModelInvariants(page);

		await selectTextInBlock(page, 0, 'anchor target');
		await executeFormattingCommand(page, 'link', { href: 'https://example.com/report?case=visual' });
		await selectTextInBlock(page, 0, 'anchor target');
		await executeFormattingCommand(page, 'fontColor', { value: '#1a73e8' });
		await selectTextInBlock(page, 0, 'plain text');
		await executeFormattingCommand(page, 'underline');

		await selectTableCells(page, 0, 0, 0, 0);
		await executeFormattingCommand(page, 'cellProperties', {
			width: '90px',
			background: '#ffeeaa',
			header: true,
		});
		await executeFormattingCommand(page, 'tableProperties', {
			width: '80%',
			alignment: 'center',
			border: '2px solid #123',
		});
		await executeFormattingCommand(page, 'resizeTableColumn', { column: 1, width: '140px' });
		await executeFormattingCommand(page, 'toggleTableCaption', { text: 'Visual QA', position: 'bottom' });

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		await expect(editable(page).locator('ul > li')).toHaveCount(2);
		await expect(editable(page).locator('table caption')).toHaveText('Visual QA');
		await expect(page.locator(FIRST_CELL)).toHaveAttribute('scope', 'col');
		await expect(editable(page).locator('a[href="https://example.com/report?case=visual"]')).toContainText(
			'anchor target',
		);

		const html = await getData(page);
		expect(html).toContain('<caption>Visual QA</caption>');
		expect(html).toContain('href="https://example.com/report?case=visual"');
		expect(html).toContain('color: #1a73e8');
		expect(html).toMatch(/<u>plain text<\/u>|text-decoration/);
		expect(html).toContain('background-color:#ffeeaa');
		expect(html).toContain('scope="col"');
		expect(html).toContain('width:140px');

		await assertInlineWysiwygStyle(page, FIRST_CELL, {
			text: 'Metric A',
			backgroundMustBeVisible: true,
			minWidth: 1,
			minHeight: 1,
		});
		await assertInlineWysiwygStyle(page, `${SECOND_CELL} p`, {
			text: '42',
			minWidth: 1,
			minHeight: 1,
		});
		await assertEditableVisualStableAfterRemount(page);
		expect(await readEditableInventory(page)).toMatchObject({ tables: 1, images: 0, links: 1 });
		expectNoConsoleIssues(consoleIssues);
	});

	test('table cells keep nested list, image, nested table and row-column selection semantics', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			[
				'<table>',
				'<tr>',
				'<td><p>Cell intro before list.</p><ul><li><strong>Nested list item</strong></li><li>Second list item</li></ul></td>',
				`<td><figure class="image"><img src="${PNG}" alt="Table chart"></figure></td>`,
				'</tr>',
				'<tr>',
				'<td><table><tr><td><p>Nested A</p></td><td><p>Nested B</p></td></tr></table></td>',
				'<td><p>Selection target</p></td>',
				'</tr>',
				'</table>',
			].join(''),
		);
		await assertModelInvariants(page);

		await expect(editable(page).locator('table')).toHaveCount(2);
		await expect(editable(page).locator('table').first().locator('ul > li')).toHaveCount(2);
		await expect(
			editable(page).locator('table').first().locator('figure.image img[alt="Table chart"]'),
		).toHaveCount(1);
		await expect(editable(page).locator('table').first().locator('table').first()).toContainText('Nested A');

		await setSelectionInTableCellParagraph(page, 0, 0, 'end');
		await executeFormattingCommand(page, 'selectTableRow', { row: 0 });
		expect(await countSelectedCellsInFirstTable(page)).toBe(2);

		await executeFormattingCommand(page, 'selectTableCells', { clear: true });
		await setSelectionInTableCellParagraph(page, 0, 1, 'end');
		await executeFormattingCommand(page, 'selectTableColumn', { column: 1 });
		expect(await countSelectedCellsInFirstTable(page)).toBe(2);

		await executeFormattingCommand(page, 'selectTableCells', { clear: true });
		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);

		const html = await getData(page);
		expect(html).toContain('<ul>');
		expect(html).toContain('<strong>Nested list item</strong>');
		expect(html).toContain('alt="Table chart"');
		expect(html.match(/<table>/g) ?? []).toHaveLength(2);
		expect(html).not.toMatch(/<script|javascript:|onerror|onclick/);

		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} table:first-of-type ul`, {
			text: /Nested list item|Second list item/,
			minWidth: 1,
			minHeight: 1,
		});
		await assertElementInside(
			page,
			`${EDITABLE_SELECTOR} table:first-of-type figure.image img[alt="Table chart"]`,
			`${EDITABLE_SELECTOR} table:first-of-type tr:first-of-type > :is(td, th):nth-child(2)`,
			2,
		);
		await assertEditableVisualStableAfterRemount(page);
		expect(await readEditableInventory(page)).toMatchObject({ tables: 2, images: 1, links: 0 });
		expectNoConsoleIssues(consoleIssues);
	});

	test('structured blocks, code, math, quote and admonition keep live shape after reload', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			[
				'<p>Structured landing point.</p>',
				'<details><summary>Specs</summary><p>Reveal <em>details body</em></p></details>',
				'<aside class="admonition admonition-warning" data-admonition-type="warning"><p class="admonition-title">Watch out</p><p>Nested warning body</p></aside>',
				'<pre><code class="language-javascript">const ok = true;</code></pre>',
				'<blockquote><p>Quoted <strong>decision</strong></p></blockquote>',
			].join(''),
		);
		await assertModelInvariants(page);

		await setSelectionInBlock(page, 0, 'end');
		await executeFormattingCommand(page, 'math', { source: '\\pi r^2', display: 'inline' });
		await setSelectionInBlock(page, 0, 'end');
		await executeFormattingCommand(page, 'math', { source: '\\int_0^1 x dx', display: 'block' });

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		await expect(editable(page).locator('details summary')).toHaveText('Specs');
		await expect(editable(page).locator('aside[data-editor-clone-admonition="true"]')).toHaveCount(1);
		await expect(editable(page).locator('pre.editor-code-block')).toContainText('const ok = true;');
		await expect(editable(page).locator('blockquote strong')).toHaveText('decision');
		await expect(editable(page).locator('[data-editor-clone-math="inline"] .katex')).toHaveCount(1);
		await expect(editable(page).locator('[data-editor-clone-math="block"] .katex')).toHaveCount(1);

		const html = await getData(page);
		expect(html).toContain('<details><summary>Specs</summary>');
		expect(html).toContain('admonition-warning');
		expect(html).toContain('<pre><code class="language-javascript">const ok = true;</code></pre>');
		expect(html).toContain('<blockquote><p>Quoted <strong>decision</strong></p></blockquote>');
		expect(html).toContain('data-editor-clone-math="inline"');
		expect(html).toContain('data-editor-clone-math="block"');

		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} blockquote strong`, {
			text: 'decision',
			fontWeightAtLeast: 600,
			minWidth: 1,
			minHeight: 1,
		});
		await assertEditableVisualStableAfterRemount(page);
		expectNoConsoleIssues(consoleIssues);
	});

	test('image caption, alt, resize, side style and image link survive visual reload', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			[
				'<p>Image stack intro before the visual asset.</p>',
				`<figure class="image"><img src="${PNG}" alt="initial chart"></figure>`,
				'<p>Image stack outro after the visual asset.</p>',
			].join(''),
		);
		await assertModelInvariants(page);

		await selectFirstBlockImage(page);
		await executeFormattingCommand(page, 'imageAltText', { alt: 'Updated responsive chart' });
		await selectFirstBlockImage(page);
		await executeFormattingCommand(page, 'resizeImage', { width: '180px' });
		await selectFirstBlockImage(page);
		await executeFormattingCommand(page, 'imageStyle', { value: 'side' });
		await selectFirstBlockImage(page);
		await executeFormattingCommand(page, 'linkImage', { href: 'https://example.com/figure?visual=1' });
		await selectFirstBlockImage(page);
		await executeFormattingCommand(page, 'toggleImageCaption', { text: 'Figure 2: resized linked chart' });

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		await expect(editable(page).locator('figure.image.image-style-side')).toHaveCount(1);
		await expect(editable(page).locator('figure.image figcaption')).toHaveText('Figure 2: resized linked chart');
		await expect(
			editable(page).locator('figure.image a[href="https://example.com/figure?visual=1"] img'),
		).toHaveCount(1);

		const html = await getData(page);
		expect(html).toContain('image-style-side');
		expect(html).toContain('alt="Updated responsive chart"');
		expect(html).toContain('href="https://example.com/figure?visual=1"');
		expect(html).toContain('width:180px');
		expect(html).toContain('<figcaption>Figure 2: resized linked chart</figcaption>');
		expect(html).not.toMatch(/javascript:|<script|onerror|onclick/);

		await assertElementInside(
			page,
			`${EDITABLE_SELECTOR} figure.image a[href="https://example.com/figure?visual=1"] img`,
			`${EDITABLE_SELECTOR} figure.image`,
			2,
		);
		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} figure.image figcaption`, {
			text: 'Figure 2: resized linked chart',
			minWidth: 1,
			minHeight: 1,
		});
		await assertEditableVisualStableAfterRemount(page);
		expect(await readEditableInventory(page)).toMatchObject({ tables: 0, images: 1, links: 1 });
		expectNoConsoleIssues(consoleIssues);
	});

	test('block style, alignment, line height and remove format preserve data shape', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			['<p>Decorated phrase with protected link target.</p>', '<p>Second line keeps a plain baseline.</p>'].join(
				'',
			),
		);
		await assertModelInvariants(page);

		await selectTextInBlock(page, 0, 'protected link');
		await executeFormattingCommand(page, 'link', { href: 'https://example.com/protected' });
		await selectTextInBlock(page, 0, 'Decorated phrase');
		await executeFormattingCommand(page, 'bold');
		await selectTextInBlock(page, 0, 'Decorated phrase');
		await executeFormattingCommand(page, 'fontBackgroundColor', { value: '#ffff00' });
		await selectTextInBlock(page, 0, 'Decorated phrase');
		await executeFormattingCommand(page, 'removeFormat');

		await setSelectionInBlock(page, 0, 'end');
		await executeFormattingCommand(page, 'alignment', { value: 'center' });
		await setSelectionInBlock(page, 0, 'end');
		await executeFormattingCommand(page, 'lineHeight', { value: '1.5' });
		await setSelectionInBlock(page, 0, 'end');
		await executeFormattingCommand(page, 'style', { value: 'lead' });

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		await expect(editable(page).locator('p.editor-style-lead')).toContainText('Decorated phrase');
		await expect(editable(page).locator('a[href="https://example.com/protected"]')).toContainText('protected link');

		const html = await getData(page);
		expect(html).toContain('editor-style-lead');
		expect(html).toContain('text-align:center');
		expect(html).toContain('line-height:1.5');
		expect(html).toContain('href="https://example.com/protected"');
		expect(html).not.toMatch(/<strong>Decorated phrase<\/strong>|background-color:\s*#ffff00/);

		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} p.editor-style-lead`, {
			text: 'Decorated phrase',
			minWidth: 1,
			minHeight: 1,
		});
		await assertEditableVisualStableAfterRemount(page);
		expect(await readEditableInventory(page)).toMatchObject({ tables: 0, images: 0, links: 1 });
		expectNoConsoleIssues(consoleIssues);
	});

	test('document affordances, legal/todo lists, footnotes, page break and rule survive reload', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			[
				'<p>Intro text needs a stable bookmark and footnote marker.</p>',
				'<ol><li>Contract overview<ol><li>Nested duty</li></ol></li><li>Payment terms</li></ol>',
				'<ul class="todo-list"><li><label><input type="checkbox" disabled>Verify scope</label></li><li><label><input type="checkbox" disabled checked>Ship notes</label></li></ul>',
				'<p>Divider target before the appendix.</p>',
			].join(''),
		);
		await assertModelInvariants(page);

		await setSelectionInBlock(page, 0, 0);
		await executeFormattingCommand(page, 'bookmark', { id: 'intro-anchor' });
		await setSelectionInBlock(page, 0, 'end');
		await executeFormattingCommand(page, 'insertFootnote');

		await setSelectionInListItem(page, 1, 0, 0);
		await executeFormattingCommand(page, 'listStyle', { value: 'lower-roman' });
		await executeFormattingCommand(page, 'listProperties', { start: 7, reversed: true });
		await executeFormattingCommand(page, 'legalList', { value: true });

		await setSelectionInListItem(page, 2, 0, 'end');
		await toggleCurrentTodoItemWithKeyboard(page);

		await setSelectionInBlock(page, 3, 'end');
		await executeFormattingCommand(page, 'horizontalLine');
		await setSelectionInBlock(page, 5, 'end');
		await executeFormattingCommand(page, 'pageBreak');

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		await expect(editable(page).locator('a.ck-bookmark#intro-anchor')).toHaveCount(1);
		await expect(editable(page).locator('sup.footnote-ref[data-footnote-id]')).toHaveCount(1);
		await expect(editable(page).locator('section.footnotes ol > li[data-footnote-id]')).toHaveCount(1);
		await expect(editable(page).locator('ol[data-editor-clone-legal-list="true"]')).toHaveCount(1);
		await expect(editable(page).locator('ol[data-editor-clone-legal-list="true"] > li')).toHaveCount(2);
		await expect(editable(page).locator('ul.todo-list input[type="checkbox"]:checked')).toHaveCount(2);
		await expect(editable(page).locator('hr')).toHaveCount(1);
		await expect(editable(page).locator('[data-editor-clone-page-break="true"]')).toHaveCount(1);

		const html = await getData(page);
		expect(html).toContain('<a id="intro-anchor" class="ck-bookmark"></a>');
		expect(html).toContain('class="footnote-ref"');
		expect(html).toContain('data-editor-clone-footnotes="true"');
		expect(html).toContain('class="legal-list"');
		expect(html).toContain('data-editor-clone-legal-list="true"');
		expect(html).toContain('style="list-style-type:lower-roman"');
		expect(html).toContain('start="7"');
		expect(html).toContain('reversed="reversed"');
		expect(html).toContain('<ul class="todo-list">');
		expect(html).toMatch(/Verify scope<\/label>/);
		expect(html).toMatch(/checked="checked"[^>]*>Verify scope/);
		expect(html).toContain('<hr>');
		expect(html).toContain('data-editor-clone-page-break="true"');
		expect(html).not.toMatch(/<script|javascript:|onerror|onclick/);

		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} sup.footnote-ref`, {
			text: '1',
			tagName: 'sup',
			minWidth: 1,
			minHeight: 1,
		});
		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} ol[data-editor-clone-legal-list="true"]`, {
			text: /Contract overview|Payment terms/,
			minWidth: 1,
			minHeight: 1,
		});

		const beforeUndo = await getData(page);
		await executeEditor(page, 'undo');
		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		expect(await getData(page), 'undo should remove the last inserted page-break snapshot').not.toBe(beforeUndo);
		await executeEditor(page, 'redo');
		await assertModelInvariants(page);
		expect(await getData(page), 'redo should restore document affordances').toBe(beforeUndo);

		await assertEditableVisualStableAfterRemount(page);
		expectNoConsoleIssues(consoleIssues);
	});

	test('media embed resize/style, rich card and audio widgets stay visually stable', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		const youtubeUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
		const cardUrl = 'https://example.test/articles/visual-oracle';
		const cardImage = 'https://example.test/assets/visual-oracle.png';
		const audioUrl = 'https://cdn.example.test/audio/visual-oracle.mp3';
		await waitForClassicEditor(page);
		await setData(
			page,
			['<p>Media stack intro before embeds.</p>', '<p>Media stack trailing paragraph.</p>'].join(''),
		);
		await assertModelInvariants(page);

		await setSelectionInBlock(page, 0, 'end');
		await insertMediaEmbed(page, youtubeUrl);
		await selectMediaEmbedInModel(page);
		await executeFormattingCommand(page, 'resizeMediaEmbed', { width: '420px' });
		await executeFormattingCommand(page, 'mediaEmbedStyle', { value: 'side' });
		await executeFormattingCommand(page, 'insertRichEmbedCard', {
			url: cardUrl,
			title: 'Visual oracle article',
			description: 'Metadata-backed card with an image and provider label.',
			image: cardImage,
			provider: 'Example',
		});
		await executeFormattingCommand(page, 'insertAudioEmbed', {
			src: audioUrl,
			mimeType: 'audio/mpeg',
			title: 'Visual oracle narration',
		});

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		await expect(editable(page).locator('.media-embed.media-embed-style-side iframe')).toHaveCount(1);
		await expect(
			editable(page).locator('figure.rich-embed-card[data-editor-clone-rich-embed-card="true"]'),
		).toHaveCount(1);
		await expect(editable(page).locator('figure.rich-embed-card img.rich-embed-card__image')).toHaveAttribute(
			'data-preview-src',
			cardImage,
		);
		await expect(editable(page).locator('figure.rich-embed-card img.rich-embed-card__image')).toHaveAttribute(
			'src',
			/^data:image\/gif/,
		);
		await expect(editable(page).locator('figure.rich-embed-card .rich-embed-card__title')).toContainText(
			'Visual oracle article',
		);
		await expect(editable(page).locator('[data-editor-clone-audio-embed="true"] audio')).toHaveCount(1);
		await assertMediaEmbedModelWidth(page, '420px');
		await assertMediaEmbedWidthNear(page, 420, 60);

		const html = await getData(page);
		expect(html).toContain('data-editor-clone-media-embed="true"');
		expect(html).toContain('media-embed-style-side');
		expect(html).toContain('youtube.com/embed/dQw4w9WgXcQ');
		expect(html).toContain('width:420px');
		expect(html).toContain('data-editor-clone-rich-embed-card="true"');
		expect(html).toContain(`data-card-url="${cardUrl}"`);
		expect(html).toContain(`data-card-image="${cardImage}"`);
		expect(html).toContain('Visual oracle article');
		expect(html).toContain('data-editor-clone-audio-embed="true"');
		expect(html).toContain(`data-audio-src="${audioUrl}"`);
		expect(html).toContain('title="Visual oracle narration"');
		expect(html).not.toMatch(/<script|javascript:|onerror|onclick/);

		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} figure.rich-embed-card`, {
			text: 'Visual oracle article',
			minWidth: 1,
			minHeight: 1,
		});
		await assertInlineWysiwygStyle(page, `${EDITABLE_SELECTOR} .editor-audio-embed__meta`, {
			text: 'Visual oracle narration',
			minWidth: 1,
			minHeight: 1,
		});
		await assertEditableVisualStableAfterRemount(page);
		expect(await readEditableInventory(page)).toMatchObject({ tables: 0, images: 1, links: 1 });
		expectNoConsoleIssues(consoleIssues);
	});
});
