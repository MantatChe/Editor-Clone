// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { extractAsyncCollaborationData, saveAsyncCollaborationData } from '@editor-clone/collaboration-core';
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

const P14_DEMO = `${CLASSIC_DEMO}?probes=1&p14Panels=1`;

async function boot(page: import('@playwright/test').Page): Promise<void> {
	await waitForClassicEditor(page, P14_DEMO);
	await expect(page.locator('#editor-clone-comments-panel .ck-comments-sidebar')).toHaveCount(1);
	await expect(page.locator('#editor-clone-track-changes-panel .ck-track-changes-sidebar')).toHaveCount(1);
	await expect(page.locator('#editor-clone-revision-history-panel .ck-revision-history')).toHaveCount(1);
}

test.describe('P14 phase smoke — real-time collaboration surfaces', () => {
	test('P14/S02/comments-sidebar-roundtrip - selected text receives an operation-backed comment marker', async ({
		page,
	}) => {
		await boot(page);
		await setData(page, '<p>Comment target</p>');
		await selectBlockRange(page, 0, 0, 7);
		await executeEditor(page, 'addCommentThread', { id: 'smoke-comment', body: 'Smoke note' });
		await expect(page.locator('mark.ck-comment-marker[data-comment-thread-id="smoke-comment"]')).toHaveCount(1);
		await expect(page.locator('#editor-clone-comments-panel .ck-comment-thread')).toContainText('Smoke note');
		await expectEditorHtmlIsParseable(page);
	});

	test('P14/S03/track-changes-real-input - suggestion mode captures typed insertion', async ({ page }) => {
		await boot(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 'end');
		await executeEditor(page, 'toggleTrackChanges', { enabled: true });
		await editable(page).click();
		await page.keyboard.type('abc');
		await flushEditorCommands(page);
		await expect(page.locator('.ck-suggestion-marker')).toHaveCount(1);
		await expect(page.locator('#editor-clone-track-changes-panel .ck-suggestion-card')).toContainText('pending');
		await expectEditorHtmlIsParseable(page);
	});

	test('P14/S03/track-changes-typed-replacement - accepting replacement drops original selection', async ({
		page,
	}) => {
		await boot(page);
		await setData(page, '<p>abc</p>');
		await selectBlockRange(page, 0, 1, 3);
		await executeEditor(page, 'toggleTrackChanges', { enabled: true });
		await page.keyboard.type('X');
		await flushEditorCommands(page);

		const insertion = await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: {
						plugins: {
							get: (name: string) => {
								repository: {
									suggestions: ReadonlyArray<{
										readonly id: string;
										readonly type: string;
										readonly proposedText?: string;
									}>;
								};
							};
						};
					};
				}
			).editor;
			return editor.plugins
				.get('TrackChangesEditing')
				.repository.suggestions.find(suggestion => suggestion.type === 'insertion');
		});
		expect(insertion).toBeTruthy();
		await executeEditor(page, 'acceptSuggestion', { suggestionId: insertion!.id });
		await expect.poll(() => getData(page)).toBe('<p>aX</p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('P14/S04/revision-history-restore - revisions can be saved, compared, and restored', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>Draft A</p>');
		await executeEditor(page, 'saveRevision', { id: 'rev-a', name: 'A', createdAt: '2026-06-20T00:00:00.000Z' });
		await setData(page, '<p>Draft B</p>');
		await executeEditor(page, 'saveRevision', { id: 'rev-b', name: 'B', createdAt: '2026-06-20T00:01:00.000Z' });
		await executeEditor(page, 'compareRevisions', { fromRevisionId: 'rev-a', toRevisionId: 'rev-b' });
		await expect(page.locator('#editor-clone-revision-history-panel .ck-revision-history__revision')).toHaveCount(2);
		await executeEditor(page, 'restoreRevision', { revisionId: 'rev-a' });
		await expect.poll(() => getData(page)).toBe('<p>Draft A</p>');
	});

	test('P14/S05/mentions-thread - mention insertion creates notification-side comment state', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>Hello </p>');
		await setSelectionInBlock(page, 0, 'end');
		await editable(page).click();
		await page.keyboard.type('@al');
		await expect(page.locator('.ck-mention-contextual .ck-mention-suggestions__item')).toContainText('@Alice');
		await page.keyboard.press('Enter');
		await flushEditorCommands(page);
		await expect(page.locator('span.mention[data-mention-id="alice"]')).toHaveCount(1);
		await expect(page.locator('#editor-clone-comments-panel .ck-comment-thread')).toContainText(
			'Mention notification',
		);
		await expectEditorHtmlIsParseable(page);
	});

	test('P14/S06/async-envelope-smoke - async collaboration data remains extractable', () => {
		const wrapped = saveAsyncCollaborationData('<p>Offline body</p>', {
			documentId: 'doc-smoke',
			clientId: 'alice',
			baseVersion: 2,
			savedAt: '2026-06-20T00:00:00.000Z',
			comments: [],
			suggestions: [],
			revisions: [],
		});
		const extracted = extractAsyncCollaborationData(wrapped);
		expect(extracted.data).toBe('<p>Offline body</p>');
		expect(extracted.states[0]?.documentId).toBe('doc-smoke');
	});
});
