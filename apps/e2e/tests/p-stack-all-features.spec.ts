// SPDX-License-Identifier: MIT

import { expect, test, type Page } from '@playwright/test';
import {
	CLASSIC_DEMO,
	clickImageWidget,
	dragResizeHandle,
	editable,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	selectBlockRange,
	selectToolbarOption,
	setData,
	setSelectionInBlock,
	setSelectionInListItem,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';
import { selectFirstTableCellRange } from './helpers/table-context.js';
import {
	clickPointerCenter,
	editorToolbar,
	pointerApplyCellProperties,
	pointerApplyImageAlt,
	pointerApplyImageLink,
	pointerApplyListProperties,
	pointerApplyTableCaption,
	pointerApplyTableColumnResize,
	pointerApplyTableProperties,
	pointerInsertImage,
	pointerSelectFirstBlockImage,
	pointerToggleLegalList,
} from './helpers/toolbar-pointer.js';

const STACK_DEMO = `${CLASSIC_DEMO}?probes=1&p14Panels=1&p15Base64Upload=1&p15Panels=1&p17Panels=1`;
const STACK_TEXT = 'LayerCake';
const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAWElEQVR42u3PQQ0AIBDAMMC/58MCP7KkVbDXdrszp04C+DPgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHg+SUwATzNImtWAAAAAElFTkSuQmCC';

async function bootStackEditor(page: Page): Promise<void> {
	await waitForClassicEditor(page, STACK_DEMO);
}

async function toolbarButton(page: Page, label: string): Promise<void> {
	await clickPointerCenter(page, editorToolbar(page).locator(`button[aria-label="${label}"]`));
	await flushEditorCommands(page);
}

async function applyButtonToStackSelection(page: Page, label: string): Promise<void> {
	await selectBlockRange(page, 0, 0, STACK_TEXT.length);
	await toolbarButton(page, label);
}

async function applySelectToStackSelection(page: Page, label: string, value: string): Promise<void> {
	await selectBlockRange(page, 0, 0, STACK_TEXT.length);
	await selectToolbarOption(page, label, value);
}

async function applyInlineSaturation(page: Page, options: { readonly link?: boolean } = {}): Promise<void> {
	for (const label of ['Bold', 'Italic', 'Underline', 'Strikethrough', 'Subscript'] as const) {
		await applyButtonToStackSelection(page, label);
	}

	let data = await getData(page);
	expect(data, 'subscript is applied before mutually-exclusive superscript is selected').toContain('<sub');

	await applyButtonToStackSelection(page, 'Superscript');

	for (const [label, value] of [
		['Font Family', 'Georgia, serif'],
		['Font Size', '28px'],
		['Font Color', '#ff0000'],
		['Background Color', '#ffff00'],
		['Highlight', 'yellowMarker'],
		['Text language', 'fr'],
	] as const) {
		await applySelectToStackSelection(page, label, value);
	}

	if (options.link !== false) {
		await selectBlockRange(page, 0, 0, STACK_TEXT.length);
		await clickPointerCenter(page, editorToolbar(page).locator('.ck-link-dialog > button[aria-label="Link"]'));
		const panel = editorToolbar(page).locator('.ck-link-dialog__panel:not([hidden])');
		await expect(panel).toBeVisible();
		await panel.locator('input[aria-label="Link URL"]').fill('https://example.test/stack');
		await clickPointerCenter(page, panel.locator('button[aria-label="Apply link"]'));
		await flushEditorCommands(page);
	}

	data = await getData(page);
	for (const fragment of [
		'<strong',
		'<em',
		'<u',
		'<s',
		'<sup',
		'font-family: Georgia, serif',
		'font-size: 28px',
		'color: #ff0000',
		'background-color: #ffff00',
		'ck-highlight-marker-yellow',
		'lang="fr"',
		'dir="ltr"',
		STACK_TEXT,
	]) {
		expect(data, `inline saturation keeps ${fragment}`).toContain(fragment);
	}
	expect(data, 'superscript replaces earlier subscript without leaving stale sub markers').not.toContain('<sub');
	if (options.link !== false) expect(data).toContain('href="https://example.test/stack"');
}

async function selectRootEnd(page: Page): Promise<void> {
	await page.evaluate(() => {
		type W = {
			createPositionAt: (target: unknown, offset: number | 'end') => unknown;
			setSelection: (position: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					model: { change: (fn: (writer: W) => void) => void; getRoot: (name: string) => unknown };
					editing: { forceRender: () => void };
				};
			}
		).editor;
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(editor.model.getRoot('main'), 'end'));
		});
		editor.editing.forceRender();
	});
	await flushEditorCommands(page);
}

async function executeWithBrowserFile<T>(
	page: Page,
	command: string,
	file: { readonly name: string; readonly type: string; readonly contents: string },
	options: Record<string, unknown> = {},
): Promise<T> {
	const result = (await page.evaluate(
		({
			name,
			fileInit,
			commandOptions,
		}: {
			readonly name: string;
			readonly fileInit: { readonly name: string; readonly type: string; readonly contents: string };
			readonly commandOptions: Record<string, unknown>;
		}) => {
			const editor = (window as Window & { editor: { execute: (command: string, value?: unknown) => unknown } })
				.editor;
			const file = new File([fileInit.contents], fileInit.name, { type: fileInit.type });
			return editor.execute(name, { ...commandOptions, file });
		},
		{ name: command, fileInit: file, commandOptions: options },
	)) as T;
	await flushEditorCommands(page);
	return result;
}

async function insertMediaEmbed(page: Page, url: string): Promise<void> {
	await selectRootEnd(page);
	await toolbarButton(page, 'Media embed');
	const panel = editorToolbar(page).locator('.ck-media-embed-dialog__panel:not([hidden])');
	await expect(panel).toBeVisible();
	await panel.locator('input[aria-label="Media URL"]').fill(url);
	await clickPointerCenter(page, panel.locator('button[aria-label="Insert media embed"]'));
	await flushEditorCommands(page);
}

test.describe('cross-feature saturation and mixed-stack regression gate', () => {
	test('same text selection accepts a deep inline stack without caret/order drift', async ({ page }) => {
		await bootStackEditor(page);
		await setData(page, `<p>${STACK_TEXT} tail</p>`);

		await applyInlineSaturation(page);
		await selectBlockRange(page, 0, STACK_TEXT.length + 1, STACK_TEXT.length + 5);
		await toolbarButton(page, 'Code');
		await selectBlockRange(page, 0, STACK_TEXT.length + 1, STACK_TEXT.length + 5);
		await expect(editorToolbar(page).locator('select[aria-label="Font Family"]')).toBeDisabled();

		const data = await getData(page);
		await setData(page, data);
		const roundTrip = await getData(page);
		for (const fragment of [
			'<strong',
			'<em',
			'<u',
			'<s',
			'<sup',
			'<code>tail</code>',
			'href="https://example.test/stack"',
			'font-family: Georgia, serif',
			'font-size: 28px',
			'color: #ff0000',
			'background-color: #ffff00',
			'ck-highlight-marker-yellow',
			'lang="fr"',
			STACK_TEXT,
			'tail',
		]) {
			expect(roundTrip, `round-trip saturated inline stack keeps ${fragment}`).toContain(fragment);
		}
		await expect(editable(page).locator('a[href="https://example.test/stack"]')).toContainText(STACK_TEXT);
		await expect(editable(page).locator('code')).toContainText('tail');
		await expectEditorHtmlIsParseable(page);
	});

	test('remove format after a saturated selection only cleans that selection', async ({ page }) => {
		await bootStackEditor(page);
		await setData(
			page,
			`<p>Keep ${STACK_TEXT} Keep</p>` +
				`<table><tr><td><p>Cell</p></td><td><p>42</p></td></tr></table>` +
				`<figure class="image"><img src="${PNG}" alt="kept image"></figure>`,
		);

		await selectBlockRange(page, 0, 5, 5 + STACK_TEXT.length);
		for (const label of ['Bold', 'Italic', 'Underline', 'Strikethrough', 'Superscript'] as const) {
			await toolbarButton(page, label);
			await selectBlockRange(page, 0, 5, 5 + STACK_TEXT.length);
		}
		for (const [label, value] of [
			['Font Family', 'Georgia, serif'],
			['Font Size', '28px'],
			['Font Color', '#0000ff'],
			['Background Color', '#ffff00'],
			['Highlight', 'greenMarker'],
			['Text language', 'fr'],
		] as const) {
			await selectToolbarOption(page, label, value);
			await selectBlockRange(page, 0, 5, 5 + STACK_TEXT.length);
		}

		await toolbarButton(page, 'Remove format');

		const firstParagraph = await editable(page)
			.locator('p')
			.first()
			.evaluate(element => ({
				hasCode: !!element.querySelector('code'),
				hasEm: !!element.querySelector('em'),
				hasHighlight: !!element.querySelector('[class*="ck-highlight-marker"]'),
				hasStrong: !!element.querySelector('strong'),
				hasStrikethrough: !!element.querySelector('s'),
				hasSup: !!element.querySelector('sup'),
				hasUnderline: !!element.querySelector('u'),
				html: element.outerHTML,
				text: element.textContent ?? '',
			}));
		expect(firstParagraph.text).toBe(`Keep ${STACK_TEXT} Keep`);
		expect(firstParagraph.hasStrong, 'remove format strips strong').toBe(false);
		expect(firstParagraph.hasEm, 'remove format strips emphasis').toBe(false);
		expect(firstParagraph.hasUnderline, 'remove format strips underline').toBe(false);
		expect(firstParagraph.hasStrikethrough, 'remove format strips strikethrough').toBe(false);
		expect(firstParagraph.hasSup, 'remove format strips superscript').toBe(false);
		expect(firstParagraph.hasCode, 'remove format strips inline code').toBe(false);
		expect(firstParagraph.hasHighlight, 'remove format strips highlight').toBe(false);
		for (const fragment of ['font-family', 'font-size', 'color:', 'background-color']) {
			expect(firstParagraph.html, `remove format strips ${fragment}`).not.toContain(fragment);
		}
		expect(firstParagraph.html, 'text language is semantic and survives remove format').toContain('lang="fr"');
		const data = await getData(page);
		expect(data).toContain('<table>');
		expect(data).toContain('alt="kept image"');
		await expectEditorHtmlIsParseable(page);
	});

	test('toolbar and command features coexist in one saturated document session', async ({ page }) => {
		await bootStackEditor(page);
		await setData(
			page,
			`<p>${STACK_TEXT} source</p>` +
				`<p>Block target</p>` +
				`<ol><li>Alpha<ol><li>Beta<ol><li>Gamma</li></ol></li></ol></li></ol>` +
				`<table><tr><td><p>Cell target</p></td><td><p>42</p></td></tr></table>` +
				`<p>Hello unclear sentence</p>`,
		);

		await applyInlineSaturation(page);
		await selectBlockRange(page, 0, STACK_TEXT.length + 1, STACK_TEXT.length + 7);
		await toolbarButton(page, 'Code');
		await selectBlockRange(page, 0, 0, 5);
		await executeEditor(page, 'addCommentThread', {
			threadId: 'stack-thread',
			comments: [{ id: 'stack-comment', authorId: 'alice', content: 'Stacked inline note' }],
		});

		await setSelectionInBlock(page, 1, 'end');
		await selectToolbarOption(page, 'Heading', 'heading2');
		await selectToolbarOption(page, 'Alignment', 'center');
		await toolbarButton(page, 'Increase indent');
		await selectToolbarOption(page, 'Line height', '2');
		await selectToolbarOption(page, 'Style', 'heading-accent');

		await setSelectionInListItem(page, 2, 0, 0);
		await selectToolbarOption(page, 'List style', 'upper-roman');
		await pointerApplyListProperties(page, { start: '5', reversed: true });
		await pointerToggleLegalList(page);

		await selectFirstTableCellRange(page, 0, 'Cell target'.length);
		await toolbarButton(page, 'Bold');
		await pointerApplyTableCaption(page, 'Stacked metrics');
		await selectFirstTableCellRange(page, 0, 'Cell target'.length);
		await pointerApplyTableProperties(page, { width: '80%', alignment: 'center' });
		await pointerApplyCellProperties(page, { width: '30%', background: '#ddeeff', header: true });
		await pointerApplyTableColumnResize(page, '180px');

		await selectBlockRange(page, 4, 6, 22);
		await executeEditor(page, 'aiQuickAction', { actionId: 'simplify' });
		await expect.poll(() => getData(page)).toContain('clearer selection');
		await setSelectionInBlock(page, 4, 'end');
		await executeEditor(page, 'math', { source: '\\pi r^2', display: 'inline' });
		await expect.poll(() => getData(page)).toContain('data-editor-clone-math="inline"');

		await pointerInsertImage(page, PNG, 'stacked inserted image', 4, 0);
		await pointerSelectFirstBlockImage(page);
		await expect
			.poll(() =>
				editable(page)
					.locator('figure.image img')
					.first()
					.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
			)
			.toBe(true);
		await executeEditor(page, 'resizeImage', { width: '120px' });
		await pointerSelectFirstBlockImage(page);
		await pointerApplyImageAlt(page, 'stacked final image');
		await pointerApplyImageLink(page, 'https://example.test/image-link');
		await pointerSelectFirstBlockImage(page);
		await selectToolbarOption(page, 'Image style', 'side');
		await clickImageWidget(page, 'figure.image');
		await dragResizeHandle(page, 'se', 36);
		await flushEditorCommands(page);

		await insertMediaEmbed(page, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');

		await selectRootEnd(page);
		await executeEditor(page, 'insertDetails', { summary: 'Stack question', content: 'Stack answer' });
		await executeEditor(page, 'insertAdmonition', { type: 'warning', title: 'Stack warning', content: 'Careful' });
		await selectRootEnd(page);
		await executeEditor(page, 'math', { source: '\\frac{1}{2}', display: 'block' });
		await executeEditor(page, 'diagram', { language: 'mermaid', source: 'graph TD; A-->B;' });
		await executeEditor(page, 'insertAudioEmbed', {
			src: 'https://example.test/audio.mp3',
			mimeType: 'audio/mpeg',
			title: 'Stack audio',
		});
		await executeEditor(page, 'insertRichEmbedCard', {
			url: 'https://example.test/stack-card',
			title: 'Stack card',
			description: 'Stack card summary',
			image: 'https://example.test/card.png',
			provider: 'Example Provider',
		});
		let data = await getData(page);
		expect(data).toContain('https://example.test/stack-card');
		await toolbarButton(page, 'Undo');
		data = await getData(page);
		expect(data).not.toContain('https://example.test/stack-card');
		expect(data).toContain('data-editor-clone-audio-embed="true"');
		await toolbarButton(page, 'Redo');
		await expect.poll(() => getData(page)).toContain('https://example.test/stack-card');
		await executeWithBrowserFile(page, 'uploadImage', {
			name: 'stack-upload.png',
			type: 'image/png',
			contents: 'stack-upload-png',
		});

		await executeEditor(page, 'exportWord', { filename: 'stacked' });
		await executeEditor(page, 'exportPdf', { filename: 'stacked', pageSize: 'A4', header: 'H', footer: 'F' });
		const exportState = await page.evaluate(
			() =>
				(
					window as Window & {
						__editorClonePhase16?: {
							wordExports?: Array<{ html?: string }>;
							pdfExports?: Array<{ filename?: string; pageSize?: string }>;
						};
					}
				).__editorClonePhase16,
		);
		const exportedHtml = exportState?.wordExports?.at(-1)?.html ?? '';
		expect(exportedHtml.replace(/<[^>]+>/gu, '')).toContain(STACK_TEXT);
		expect(exportState?.pdfExports?.at(-1)).toMatchObject({ filename: 'stacked.pdf', pageSize: 'A4' });

		data = await getData(page);
		for (const fragment of [
			'<comment-start',
			'href="https://example.test/stack"',
			'class="editor-style-heading-accent"',
			'text-align:center',
			'margin-left:40px',
			'line-height:2',
			'list-style-type:upper-roman',
			'start="5"',
			'reversed="reversed"',
			'data-editor-clone-legal-list="true"',
			'<code>source</code>',
			'<caption>Stacked metrics</caption>',
			'<strong>Cell target</strong>',
			'background-color:#ddeeff',
			'width:180px',
			'clearer selection',
			'alt="stacked final image"',
			'href="https://example.test/image-link"',
			'image-style-side',
			'youtube.com/embed/dQw4w9WgXcQ',
			'<details><summary>Stack question</summary><p>Stack answer</p></details>',
			'admonition-warning',
			'data-editor-clone-math="inline"',
			'data-editor-clone-math="block"',
			'data-diagram-language="mermaid"',
			'data-editor-clone-audio-embed="true"',
			'https://example.test/stack-card',
			'data:image/png;base64,',
		]) {
			expect(data, `saturated document keeps ${fragment}`).toContain(fragment);
		}
		await expect(editable(page).locator('table figure.image')).toHaveCount(0);
		await expect(editable(page).locator('table .media-embed')).toHaveCount(0);
		await expectEditorHtmlIsParseable(page);
	});
});
