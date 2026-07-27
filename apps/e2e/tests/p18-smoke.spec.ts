// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	selectBlockRange,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';

const P18_DEMO = `${CLASSIC_DEMO}?probes=1`;

test.describe('P18 phase smoke — advanced editing ergonomics', () => {
	test('P18/S01/hard-break-keyboard - Shift+Enter creates a hard break inside a paragraph', async ({ page }) => {
		await waitForClassicEditor(page, P18_DEMO);
		await setData(page, '<p>alpha</p>');
		await setSelectionInBlock(page, 0, 2);
		await page.keyboard.press('Shift+Enter');
		await flushEditorCommands(page);
		await expect.poll(() => getData(page)).toBe('<p>al<br>pha</p>');
	});

	test('P18/S02/gap-cursor-widget-boundary - typing at a widget gap creates an editable paragraph', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P18_DEMO);
		await setData(page, '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>');
		await page.evaluate(() => {
			type SmokeWriter = {
				createPositionAt: (root: unknown, offset: number) => unknown;
				setSelection: (position: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: {
							change: (fn: (writer: SmokeWriter) => void) => void;
							getRoot: (name: string) => unknown;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.ui.view.editableView.element.focus();
			editor.model.change(writer =>
				writer.setSelection(writer.createPositionAt(editor.model.getRoot('main'), 1)),
			);
			editor.editing.forceRender();
		});
		await page.keyboard.type('gap');
		await flushEditorCommands(page);
		await expect.poll(() => getData(page)).toContain('<p>gap</p>');
	});

	test('P18/S03/placeholder-trailing-node - empty configured blocks show placeholders without serializing them', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P18_DEMO);
		await setData(page, '<p></p>');
		await expect(editable(page).locator('[data-editor-clone-placeholder]')).toHaveCount(1);
		await expect.poll(() => getData(page)).toBe('<p></p>');
	});

	test('P18/S05/details-and-admonition - structured blocks serialize semantic HTML', async ({ page }) => {
		await waitForClassicEditor(page, P18_DEMO);
		await executeEditor(page, 'insertDetails', { summary: 'Question', content: 'Answer', collapsed: false });
		await executeEditor(page, 'insertAdmonition', { type: 'warning', title: 'Watch out', content: 'Careful' });
		const data = await getData(page);
		expect(data).toContain('<details><summary>Question</summary><p>Answer</p></details>');
		expect(data).toContain('admonition-warning');
		await expectEditorHtmlIsParseable(page);
	});

	test('P18/S06/invisible-characters-overlay - markers stay editing-only and preserve selection offsets', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P18_DEMO);
		await setData(page, '<p>A B\tC\u200bD<br>E</p>');
		await selectBlockRange(page, 0, 0, 3);
		await executeEditor(page, 'invisibleCharacters');
		await flushEditorCommands(page);
		await expect(page.locator('.editor-invisible-characters__marker[data-kind="space"]')).toHaveCount(1);
		await expect.poll(() => getData(page)).toBe('<p>A B\tC​D<br>E</p>');
	});
});
