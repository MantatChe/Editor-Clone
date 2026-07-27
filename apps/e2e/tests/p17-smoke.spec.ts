// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	expectEditorHtmlIsParseable,
	getData,
	selectBlockRange,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';

const P17_DEMO = `${CLASSIC_DEMO}?probes=1&p17Panels=1`;

async function boot(page: import('@playwright/test').Page): Promise<void> {
	await waitForClassicEditor(page, P17_DEMO);
	await expect(page.locator('#editor-clone-ai-quick-actions-panel .ck-ai-quick-actions')).toHaveCount(1);
	await expect(page.locator('#editor-clone-ai-chat-panel .ck-ai-chat-sidebar')).toHaveCount(1);
}

test.describe('P17 phase smoke — AI assistance', () => {
	test('P17/S01-S02/quick-action-selection - quick action replaces selected text through provider stream', async ({
		page,
	}) => {
		await boot(page);
		await setData(page, '<p>Hello unclear sentence</p>');
		await selectBlockRange(page, 0, 6, 22);
		await executeEditor(page, 'aiQuickAction', { actionId: 'simplify' });
		await expect.poll(() => getData(page)).toBe('<p>Hello clearer selection</p>');
	});

	test('P17/S03/chat-sidebar-insert - chat sidebar response can be inserted at the caret', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>Hello </p>');
		await setSelectionInBlock(page, 0, 'end');
		const sidebar = page.locator('#editor-clone-ai-chat-panel .ck-ai-chat-sidebar');
		await sidebar.locator('.ck-ai-chat__input').fill('Continue this sentence.');
		await sidebar.locator('.ck-ai-chat__form').evaluate((form: HTMLFormElement) => {
			form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		});
		await expect(sidebar.locator('.ck-ai-chat-message--assistant')).toContainText('Assistant response');
		await sidebar.locator('.ck-ai-chat__insert-latest').click();
		await expect.poll(() => getData(page)).toBe('<p>Hello Assistant response</p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('P17/S04/chat-shortcut-context - shortcut uses selected text context before closing', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>Hello selected world</p>');
		await selectBlockRange(page, 0, 6, 14);
		const sidebar = page.locator('#editor-clone-ai-chat-panel .ck-ai-chat-sidebar');
		await expect(sidebar.locator('.ck-ai-chat__shortcuts')).toBeVisible();
		await sidebar.locator('button[data-shortcut-id="outlineCustom"]').click();
		await expect(sidebar.locator('.ck-ai-chat-message--assistant')).toContainText('Outline result');
		await expect(sidebar.locator('.ck-ai-chat__shortcuts')).toBeHidden();
	});

	test('P17/S05/ai-review-accept - review issue creates comments/track-change state and can be accepted', async ({
		page,
	}) => {
		await boot(page);
		await setData(page, '<p>Ths text is unclear.</p>');
		const snapshot = await executeEditor<{ issues: Array<{ id: string }> }>(page, 'aiReviewRun', { maxIssues: 3 });
		await expect.poll(() => getData(page)).toContain('<suggestion-start');
		await executeEditor(page, 'aiReviewAccept', { issueId: snapshot.issues[0]!.id });
		await expect.poll(() => getData(page)).toBe('<p>This text is unclear.</p>');
	});

	test('P17/S06/ai-translate-selection - translate preview can be rejected after real selection', async ({
		page,
	}) => {
		await boot(page);
		await setData(page, '<p>Hello world.</p>');
		await selectBlockRange(page, 0, 0, 5);
		const snapshot = await executeEditor<{ segments: Array<{ id: string }> }>(page, 'aiTranslateRun', {
			targetLanguage: 'French',
		});
		await expect.poll(() => getData(page)).toContain('<suggestion-start');
		await executeEditor(page, 'aiTranslateReject', { segmentId: snapshot.segments[0]?.id });
		await editable(page).click();
		await expect.poll(() => getData(page)).toBe('<p>Hello world.</p>');
	});
});
