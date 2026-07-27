// SPDX-License-Identifier: MIT

import { expect, type Page, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	pasteHtml,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

const P18_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P18_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);
const P18_DEMO = `${CLASSIC_DEMO}?probes=1`;

interface P18BrowserProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	run(page: Page): Promise<void>;
}

async function bootPhase18Editor(page: Page): Promise<void> {
	await waitForClassicEditor(page, P18_DEMO);
}

async function executeEditor<T>(page: Page, command: string, payload?: unknown): Promise<T> {
	return page.evaluate(
		([name, options]) => {
			const editor = (window as Window & { editor: { execute: (command: string, value?: unknown) => unknown } })
				.editor;
			return editor.execute(name as string, options);
		},
		[command, payload],
	) as Promise<T>;
}

async function setRootSelection(page: Page, offset: number): Promise<void> {
	await page.evaluate(selectionOffset => {
		type W = {
			createPositionAt: (target: unknown, offset: number) => unknown;
			setSelection: (position: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					model: {
						change: (fn: (writer: W) => void) => void;
						getRoot: (name: string) => unknown;
					};
					editing: { forceRender: () => void };
				};
			}
		).editor;
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(editor.model.getRoot('main'), selectionOffset as number));
		});
		editor.editing.forceRender();
	}, offset);
}

async function getSelectionSnapshot(page: Page): Promise<{ parentName: string; offset: number }> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						selection: {
							getFirstPosition: () => { parent: { name?: string; rootName?: string }; offset: number };
						};
					};
				};
			}
		).editor;
		const position = editor.model.selection.getFirstPosition();
		if (position.parent.name === '$root') {
			return {
				parentName: `$root:${position.parent.rootName ?? 'main'}`,
				offset: position.offset,
			};
		}
		return {
			parentName: position.parent.name ?? `$root:${position.parent.rootName ?? 'main'}`,
			offset: position.offset,
		};
	});
}

async function getSelectedBlockNames(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		type Position = { parent: Root | Block; offset: number };
		type Range = { start: Position; end: Position };
		type Block = { name: string; startOffset: number; endOffset: number };
		type Root = {
			name: '$root';
			rootName?: string;
			childCount: number;
			maxOffset: number;
			getChildren: () => Iterable<Block>;
		};
		const editor = (
			window as Window & {
				editor: {
					model: {
						selection: {
							getRanges: () => Iterable<Range>;
							containsEntireContent: (root: Root) => boolean;
						};
					};
				};
			}
		).editor;
		const names: string[] = [];
		for (const range of editor.model.selection.getRanges()) {
			const root = range.start.parent;
			if (
				root.name !== '$root' ||
				!('getChildren' in root) ||
				range.end.parent !== root ||
				editor.model.selection.containsEntireContent(root)
			) {
				continue;
			}
			for (const child of root.getChildren()) {
				if (child.startOffset >= range.start.offset && child.endOffset <= range.end.offset) {
					names.push(child.name);
				}
			}
		}
		return names;
	});
}

export const P18_BROWSER_MATRIX: readonly P18BrowserProbe[] = [
	{
		id: 'hard-break-shift-enter-real-keyboard',
		phase: 'P18',
		slice: 'S01',
		title: 'Shift+Enter inserts a <br> hard break without splitting the paragraph',
		run: async page => {
			await setData(page, '<p>onetwo</p>');
			await setSelectionInBlock(page, 0, 3);
			await page.keyboard.press('Shift+Enter');
			await flushEditorCommands(page);

			await expect.poll(() => getData(page)).toBe('<p>one<br>two</p>');
			await expect(page.locator('[data-editor-clone-editable=\"true\"] p br')).toHaveCount(1);
		},
	},
	{
		id: 'hard-break-normal-enter-still-splits',
		phase: 'P18',
		slice: 'S01',
		title: 'Normal Enter after a hard break still uses paragraph splitting semantics',
		run: async page => {
			await setData(page, '<p>one<br>two</p>');
			await setSelectionInBlock(page, 0, 4);
			await page.keyboard.press('Enter');
			await flushEditorCommands(page);

			await expect.poll(() => getData(page)).toBe('<p>one<br></p><p>two</p>');
		},
	},
	{
		id: 'hard-break-code-block-newline',
		phase: 'P18',
		slice: 'S01',
		title: 'Shift+Enter inside a code block keeps code newline semantics instead of inserting a hardBreak object',
		run: async page => {
			await setData(page, '<pre><code>onetwo</code></pre>');
			await setSelectionInBlock(page, 0, 3);
			await page.keyboard.press('Shift+Enter');
			await flushEditorCommands(page);

			await expect.poll(() => getData(page)).toBe('<pre><code class="language-plaintext">one\ntwo</code></pre>');
		},
	},
	{
		id: 'hard-break-paste-html-roundtrip',
		phase: 'P18',
		slice: 'S01',
		title: 'HTML paste round-trips <br> through the model and serializer',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pasteHtml(page, '<p>pasted<br>line</p>');
			await flushEditorCommands(page);

			await expect.poll(() => getData(page)).toBe('<p>pasted<br>line</p>');
		},
	},
	{
		id: 'hard-break-undo-redo-command',
		phase: 'P18',
		slice: 'S01',
		title: 'Hard break insertion is one undoable/redoable model batch',
		run: async page => {
			await setData(page, '<p>onetwo</p>');
			await setSelectionInBlock(page, 0, 3);
			await executeEditor(page, 'insertHardBreak');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>one<br>two</p>');

			await executeEditor(page, 'undo');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>onetwo</p>');

			await executeEditor(page, 'redo');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>one<br>two</p>');
		},
	},
	{
		id: 'gap-cursor-arrow-widget-boundaries',
		phase: 'P18',
		slice: 'S02',
		title: 'Arrow keys traverse paragraph to table, horizontal-line, image, media, page-break, and back to text',
		run: async page => {
			await setData(
				page,
				[
					'<p>A</p>',
					'<table><tr><td><p>T</p></td></tr></table>',
					'<hr>',
					'<figure><img src="/x.png" alt="x"></figure>',
					'<div data-editor-clone-media-embed="true" data-url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></div>',
					'<div class="page-break" data-editor-clone-page-break="true"></div>',
					'<p>Z</p>',
				].join(''),
			);
			await setSelectionInBlock(page, 0, 'end');

			await page.keyboard.press('ArrowRight');
			await flushEditorCommands(page);
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: '$root:main', offset: 1 });
			await expect(page.locator('table[data-editor-clone-gap-cursor-before="true"]')).toHaveCount(1);

			for (const offset of [2, 3, 4, 5, 6]) {
				await page.keyboard.press('ArrowRight');
				await flushEditorCommands(page);
				await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: '$root:main', offset });
				if (offset === 3) {
					await expect(page.locator('hr[data-editor-clone-gap-cursor-after="true"]')).toHaveCount(1);
				}
			}
			await expect(page.locator('[data-editor-clone-gap-cursor-after="true"].editor-page-break-widget')).toHaveCount(1);

			await page.keyboard.press('ArrowRight');
			await flushEditorCommands(page);
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: 'paragraph', offset: 0 });

			await page.keyboard.press('ArrowLeft');
			await flushEditorCommands(page);
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: '$root:main', offset: 6 });
		},
	},
	{
		id: 'gap-cursor-pointer-widget-halves',
		phase: 'P18',
		slice: 'S02',
		title: 'Pointer clicks on widget halves land before or after the block object',
		run: async page => {
			await setData(page, '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>');
			const imageWidget = page.locator('[data-editor-clone-widget="true"].editor-image-widget');
			await expect(imageWidget).toHaveCount(1);
			const box = await imageWidget.boundingBox();
			if (!box) throw new Error('image widget has no bounding box');

			await page.mouse.click(box.x + box.width / 2, box.y + 2);
			await flushEditorCommands(page);
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: '$root:main', offset: 1 });
			await expect(imageWidget).toHaveAttribute('data-editor-clone-gap-cursor-before', 'true');

			await page.mouse.click(box.x + box.width / 2, box.y + box.height - 2);
			await flushEditorCommands(page);
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: '$root:main', offset: 2 });
			await expect(imageWidget).toHaveAttribute('data-editor-clone-gap-cursor-after', 'true');
		},
	},
	{
		id: 'gap-cursor-typing-inserts-paragraph',
		phase: 'P18',
		slice: 'S02',
		title: 'Typing at a gap creates a new editable paragraph at that gap',
		run: async page => {
			await setData(page, '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>');
			await setRootSelection(page, 1);
			await page.keyboard.type('x');
			await flushEditorCommands(page);

			await expect
				.poll(() => getData(page))
				.toBe('<p>A</p><p>x</p><figure class="image"><img src="/x.png" alt="x"></figure><p>B</p>');
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: 'paragraph', offset: 1 });
		},
	},
	{
		id: 'gap-cursor-enter-inserts-paragraph',
		phase: 'P18',
		slice: 'S02',
		title: 'Enter at a gap creates an empty paragraph before the object',
		run: async page => {
			await setData(page, '<p>A</p><div class="page-break" data-editor-clone-page-break="true"></div><p>B</p>');
			await setRootSelection(page, 1);
			await page.keyboard.press('Enter');
			await flushEditorCommands(page);

			await expect
				.poll(() => getData(page))
				.toBe('<p>A</p><p></p><div class="page-break" data-editor-clone-page-break="true"></div><p>B</p>');
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: 'paragraph', offset: 0 });
		},
	},
	{
		id: 'placeholder-empty-block-editing-only',
		phase: 'P18',
		slice: 'S03',
		title: 'Empty configured blocks show editing-only placeholder text that disappears on input',
		run: async page => {
			await setData(page, '<p></p>');
			const placeholder = page.locator(
				'[data-editor-clone-editable="true"] p[data-editor-clone-placeholder="Type here…"][data-editor-clone-placeholder-empty="true"]',
			);
			await expect(placeholder).toHaveCount(1);
			await expect.poll(() => getData(page)).toBe('<p></p>');

			await setSelectionInBlock(page, 0, 0);
			await page.keyboard.type('Hello');
			await flushEditorCommands(page);

			await expect(page.locator('[data-editor-clone-editable="true"] p[data-editor-clone-placeholder]')).toHaveCount(0);
			await expect.poll(() => getData(page)).toBe('<p>Hello</p>');
		},
	},
	{
		id: 'trailing-node-terminal-widget-typing',
		phase: 'P18',
		slice: 'S03',
		title: 'Terminal block widgets receive a trailing editable paragraph for continued typing',
		run: async page => {
			await setData(page, '<figure><img src="/x.png" alt="x"></figure>');
			await expect
				.poll(() => getData(page))
				.toBe('<figure class="image"><img src="/x.png" alt="x"></figure><p></p>');
			await expect.poll(() => getSelectionSnapshot(page)).toEqual({ parentName: 'paragraph', offset: 0 });
			await setSelectionInBlock(page, 1, 0);

			await page.keyboard.type('after');
			await flushEditorCommands(page);

			await expect
				.poll(() => getData(page))
				.toBe('<figure class="image"><img src="/x.png" alt="x"></figure><p>after</p>');
		},
	},
	{
		id: 'drag-handle-click-selects-block',
		phase: 'P18',
		slice: 'S04',
		title: 'Clicking the block handle gutter selects the corresponding root-level block',
		run: async page => {
			await setData(page, '<p>A</p><h2>Title</h2><table><tr><td><p>T</p></td></tr></table><p>Z</p>');
			const heading = page.locator('[data-editor-clone-editable="true"] h2[data-editor-clone-block-handle="true"]');
			await expect(heading).toHaveCount(1);
			const box = await heading.boundingBox();
			if (!box) throw new Error('heading block has no bounding box');

			await page.mouse.click(box.x + 4, box.y + Math.min(12, box.height / 2));
			await flushEditorCommands(page);

			await expect.poll(() => getSelectedBlockNames(page)).toEqual(['heading2']);
			await expect(heading).toHaveAttribute('data-editor-clone-block-selected', 'true');
			await expect
				.poll(() => getData(page))
				.toBe('<p>A</p><h2>Title</h2><table><tr><td><p>T</p></td></tr></table><p>Z</p>');
		},
	},
	{
		id: 'block-selection-copy-delete-keyboard',
		phase: 'P18',
		slice: 'S04',
		title: 'Selected blocks expose copy/delete commands and keyboard previous/next selection',
		run: async page => {
			await setData(page, '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>Z</p>');
			await executeEditor(page, 'selectBlock', { index: 1 });
			await page.locator('[data-editor-clone-editable="true"]').focus();
			await flushEditorCommands(page);
			await expect.poll(() => getSelectedBlockNames(page)).toEqual(['image']);

			const imageCopy = await executeEditor<{ html: string; text: string } | null>(page, 'copySelectedBlocks');
			expect(imageCopy?.html).toBe('<figure class="image"><img src="/x.png" alt="x"></figure>');

			await page.keyboard.press('Backspace');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>A</p><p>Z</p>');

			await setSelectionInBlock(page, 0, 'end');
			await page.keyboard.press('Alt+Shift+ArrowDown');
			await flushEditorCommands(page);
			await expect.poll(() => getSelectedBlockNames(page)).toEqual(['paragraph']);
			await expect(page.locator('[data-editor-clone-editable="true"] p').nth(1)).toHaveAttribute(
				'data-editor-clone-block-selected',
				'true',
			);
		},
	},
	{
		id: 'block-selection-keyboard-move-selected-blocks',
		phase: 'P18',
		slice: 'S05',
		title: 'Selected root blocks move up and down through explicit keyboard move shortcuts',
		run: async page => {
			await setData(page, '<p>A</p><p>B</p><p>C</p>');
			await executeEditor(page, 'selectBlock', { index: 1 });
			await page.locator('[data-editor-clone-editable="true"]').focus();
			await flushEditorCommands(page);

			await page.keyboard.press('Control+Alt+Shift+ArrowUp');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>B</p><p>A</p><p>C</p>');
			await expect(page.locator('[data-editor-clone-editable="true"] p').first()).toHaveAttribute(
				'data-editor-clone-block-selected',
				'true',
			);

			await page.keyboard.press('Control+Alt+Shift+ArrowDown');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>A</p><p>B</p><p>C</p>');
			await expect(page.locator('[data-editor-clone-editable="true"] p').nth(1)).toHaveAttribute(
				'data-editor-clone-block-selected',
				'true',
			);
		},
	},
	{
		id: 'drag-handle-pointer-drag-reorders-block',
		phase: 'P18',
		slice: 'S05',
		title: 'Dragging a block handle reorders the root-level block and keeps markers editing-only',
		run: async page => {
			await setData(page, '<p>A</p><h2>B</h2><p>C</p><p>D</p>');
			const heading = page.locator('[data-editor-clone-editable="true"] h2[data-editor-clone-block-handle="true"]');
			const lastParagraph = page.locator('[data-editor-clone-editable="true"] p').nth(2);
			await expect(heading).toHaveCount(1);
			await expect(lastParagraph).toHaveCount(1);
			const headingBox = await heading.boundingBox();
			const lastBox = await lastParagraph.boundingBox();
			if (!headingBox || !lastBox) throw new Error('drag-handle reorder blocks have no bounding boxes');

			const startX = headingBox.x + 4;
			const startY = headingBox.y + Math.min(12, headingBox.height / 2);
			const dropY = lastBox.y + lastBox.height - 2;
			await page.mouse.move(startX, startY);
			await page.mouse.down();
			await page.mouse.move(startX, startY + 8);
			await page.mouse.move(startX, dropY, { steps: 6 });
			await page.mouse.up();
			await flushEditorCommands(page);

			await expect.poll(() => getData(page)).toBe('<p>A</p><p>C</p><p>D</p><h2>B</h2>');
			await expect(page.locator('[data-editor-clone-editable="true"] h2')).toHaveAttribute(
				'data-editor-clone-block-selected',
				'true',
			);
			await expect.poll(() => getData(page)).not.toContain('data-editor-clone-block-drop');
		},
	},
	{
		id: 'details-insert-command-roundtrip',
		phase: 'P18',
		slice: 'S06',
		title: 'insertDetails creates editable summary/content and serializes direct semantic details HTML',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await executeEditor(page, 'insertDetails', { summary: 'Question', content: 'Answer', collapsed: false });
			await flushEditorCommands(page);

			await expect
				.poll(() => getData(page))
				.toBe('<p></p><details><summary>Question</summary><p>Answer</p></details>');
			const details = page.locator('[data-editor-clone-editable="true"] details[data-editor-clone-details="true"]');
			await expect(details).toHaveCount(1);
			await expect(details.locator('> summary[contenteditable="true"]')).toHaveText('Question');
			await expect(details.locator('[data-editor-clone-details-content="true"] p')).toHaveText('Answer');
		},
	},
	{
		id: 'details-toggle-collapse-editing-only',
		phase: 'P18',
		slice: 'S06',
		title: 'toggleDetailsCollapse changes editing state without serializing editing metadata by default',
		run: async page => {
			await setData(page, '<details open><summary>More</summary><p>A</p></details>');
			await executeEditor(page, 'toggleDetailsCollapse');
			await flushEditorCommands(page);

			const details = page.locator('[data-editor-clone-editable="true"] details[data-editor-clone-details="true"]');
			await expect(details).toHaveAttribute('data-editor-clone-details-collapsed', 'true');
			await expect(details).not.toHaveAttribute('open', 'open');
			await expect.poll(() => getData(page)).toBe('<details><summary>More</summary><p>A</p></details>');
			await expect.poll(() => getData(page)).not.toContain('data-editor-clone-details');
		},
	},
	{
		id: 'admonition-insert-command-roundtrip',
		phase: 'P18',
		slice: 'S07',
		title: 'insertAdmonition creates editable title/content and serializes semantic typed callout HTML',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await executeEditor(page, 'insertAdmonition', {
				type: 'warning',
				title: 'Watch out',
				content: 'Be careful',
				icon: '⚠',
			});
			await flushEditorCommands(page);

			await expect
				.poll(() => getData(page))
				.toBe(
					'<p></p><aside class="admonition admonition-warning" data-admonition-type="warning" data-admonition-icon="⚠"><p class="admonition-title">Watch out</p><p>Be careful</p></aside>',
				);
			const admonition = page.locator('[data-editor-clone-editable="true"] aside[data-editor-clone-admonition="true"]');
			await expect(admonition).toHaveCount(1);
			await expect(admonition).toHaveAttribute('data-editor-clone-admonition-type', 'warning');
			await expect(admonition.locator('> p[data-editor-clone-admonition-title="true"]')).toHaveText('Watch out');
			await expect(admonition.locator('[data-editor-clone-admonition-content="true"] p')).toHaveText('Be careful');
			await expect.poll(() => getData(page)).not.toContain('data-editor-clone-admonition');
		},
	},
	{
		id: 'admonition-type-command-roundtrip',
		phase: 'P18',
		slice: 'S07',
		title: 'setAdmonitionType changes variant and generated title without leaking editing metadata',
		run: async page => {
			await setData(
				page,
				'<aside class="admonition admonition-note" data-admonition-type="note"><p class="admonition-title">Note</p><p>A</p></aside>',
			);
			await page
				.locator('[data-editor-clone-editable="true"] aside[data-editor-clone-admonition="true"] p')
				.first()
				.click();
			await executeEditor(page, 'setAdmonitionType', { type: 'danger' });
			await flushEditorCommands(page);

			const admonition = page.locator('[data-editor-clone-editable="true"] aside[data-editor-clone-admonition="true"]');
			await expect(admonition).toHaveAttribute('data-editor-clone-admonition-type', 'danger');
			await expect(admonition.locator('> p[data-editor-clone-admonition-title="true"]')).toHaveText('Danger');
			await expect
				.poll(() => getData(page))
				.toBe(
					'<aside class="admonition admonition-danger" data-admonition-type="danger"><p class="admonition-title">Danger</p><p>A</p></aside>',
				);
			await expect.poll(() => getData(page)).not.toContain('data-editor-clone-admonition');
		},
	},
	{
		id: 'invisible-characters-overlay-markers',
		phase: 'P18',
		slice: 'S08',
		title: 'Invisible characters toggle renders editing-only markers without changing data or selection offsets',
		run: async page => {
			await setData(page, '<p>A B\tC\u200bD<br>E</p>');
			await setSelectionInBlock(page, 0, 2);
			const beforeData = await getData(page);
			const beforeSelection = await getSelectionSnapshot(page);

			await executeEditor(page, 'invisibleCharacters');
			await flushEditorCommands(page);

			await expect(
				page.locator('.editor-invisible-characters__layer[contenteditable="false"][aria-hidden="true"]'),
			).toHaveCount(1);
			for (const kind of ['space', 'tab', 'zwsp', 'hardBreak', 'paragraphEnd']) {
				await expect
					.poll(() => page.locator(`.editor-invisible-characters__marker[data-kind="${kind}"]`).count())
					.toBe(1);
			}
			await expect.poll(() => getData(page)).toBe(beforeData);
			await expect.poll(() => getSelectionSnapshot(page)).toEqual(beforeSelection);

			await executeEditor(page, 'invisibleCharacters');
			await flushEditorCommands(page);

			await expect(page.locator('.editor-invisible-characters__layer')).toHaveCount(0);
			await expect.poll(() => getData(page)).toBe(beforeData);
			await expect.poll(() => getSelectionSnapshot(page)).toEqual(beforeSelection);
		},
	},
	{
		id: 'invisible-characters-native-selection-text-clean',
		phase: 'P18',
		slice: 'S08',
		title: 'Invisible character overlays stay out of native selected/copied text',
		run: async page => {
			await setData(page, '<p>A B<br>C\u200bD</p>');
			const beforeData = await getData(page);
			await executeEditor(page, 'invisibleCharacters');
			await flushEditorCommands(page);

			const selectedText = await page.evaluate(() => {
				const editor = (
					window as Window & {
						editor: {
							ui: { view: { editableView: { element: HTMLElement } } };
						};
					}
				).editor;
				const editable = editor.ui.view.editableView.element;
				const range = document.createRange();
				range.selectNodeContents(editable);
				const selection = window.getSelection();
				if (!selection) throw new Error('missing native selection');
				selection.removeAllRanges();
				selection.addRange(range);
				return selection.toString();
			});

			expect(selectedText).toContain('A B');
			expect(selectedText).toContain('C\u200bD');
			expect(selectedText).not.toContain('·');
			expect(selectedText).not.toContain('↵');
			expect(selectedText).not.toContain('¶');
			expect(selectedText).not.toContain('ZWSP');
			await expect.poll(() => getData(page)).toBe(beforeData);
		},
	},
];

test.describe(`P18 browser feature matrix (${P18_FEATURE_ROUNDS} rounds)`, () => {
	// The default 10-round browser gate intentionally cold-boots the playground for
	// every probe. Give transient local Vite/Chromium start stalls room to recover
	// without weakening any feature assertion.
	test.describe.configure({ timeout: 60_000 });

	for (let round = 1; round <= P18_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P18_FEATURE_ROUNDS);
		for (const probe of P18_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await bootPhase18Editor(page);
				await probe.run(page);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});
