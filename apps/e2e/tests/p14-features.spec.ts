// SPDX-License-Identifier: MIT

import { expect, type Page, test } from '@playwright/test';
import {
	extractAsyncCollaborationData,
	mergeAsyncCollaborationData,
	saveAsyncCollaborationData,
	type AsyncCollaborationState,
} from '@editor-clone/collaboration-core';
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
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

const P14_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P14_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);
const P14_DEMO = `${CLASSIC_DEMO}?probes=1&p14Panels=1`;

interface P14BrowserProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
}

interface BrowserSuggestion {
	readonly id: string;
	readonly type: 'insertion' | 'deletion';
	readonly status: string;
	readonly proposedText?: string;
	readonly conflictsWith: readonly string[];
}

async function bootPhase14Editor(page: Page): Promise<void> {
	await waitForClassicEditor(page, P14_DEMO);
	await expect(page.locator('#editor-clone-comments-panel .ck-comments-sidebar')).toHaveCount(1);
	await expect(page.locator('#editor-clone-track-changes-panel .ck-track-changes-sidebar')).toHaveCount(1);
	await expect(page.locator('#editor-clone-revision-history-panel .ck-revision-history')).toHaveCount(1);
}

async function executeEditor<T>(page: Page, fn: string, payload?: unknown): Promise<T> {
	return page.evaluate(
		([name, options]) => {
			const editor = (window as Window & { editor: { execute: (command: string, value?: unknown) => unknown } })
				.editor;
			return editor.execute(name as string, options);
		},
		[fn, payload],
	) as Promise<T>;
}

async function readTrackChangesSuggestions(page: Page): Promise<BrowserSuggestion[]> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					plugins: {
						get: (name: string) => { repository: { suggestions: readonly BrowserSuggestion[] } };
					};
				};
			}
		).editor;
		return [...editor.plugins.get('TrackChangesEditing').repository.suggestions];
	});
}

export const P14_BROWSER_MATRIX: readonly P14BrowserProbe[] = [
	{
		id: 'real-time-comments-sidebar-roundtrip',
		phase: 'P14',
		slice: 'S02',
		title: 'comments create operation-backed anchors and live sidebar rows',
		run: async page => {
			await setData(page, '<p>Comment target</p>');
			await selectBlockRange(page, 0, 0, 'Comment'.length);
			await executeEditor(page, 'addCommentThread', {
				id: 'thread-e2e',
				body: 'Needs review',
				createdAt: '2026-06-18T00:00:00.000Z',
			});
			await flushEditorCommands(page);

			await expect(page.locator('mark.ck-comment-marker[data-comment-thread-id="thread-e2e"]')).toHaveCount(1);
			await expect(page.locator('#editor-clone-comments-panel .ck-comment-thread')).toContainText('Needs review');
			expect(await getData(page)).toContain('<comment-start');
			expect(await getData(page)).toContain('thread-e2e');
		},
	},
	{
		id: 'track-changes-real-input',
		phase: 'P14',
		slice: 'S03',
		title: 'suggestion mode intercepts real keyboard input into pending suggestions',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 'end');
			await executeEditor(page, 'toggleTrackChanges', { enabled: true });
			await editable(page).click();
			await page.keyboard.type('abc');
			await flushEditorCommands(page);

			await expect(page.locator('.ck-suggestion-marker')).toHaveCount(1);
			await expect(page.locator('#editor-clone-track-changes-panel .ck-suggestion-card')).toHaveCount(1);
			await expect(page.locator('#editor-clone-track-changes-panel .ck-suggestion-card').first()).toContainText(
				'pending',
			);
			const data = await getData(page);
			expect(data).toContain('<suggestion-start');
			expect(data).toContain('abc');
		},
	},
	{
		id: 'track-changes-typed-replacement-resolution',
		phase: 'P14',
		slice: 'S03',
		title: 'typed replacements accept or reject insertion/deletion pairs together',
		run: async page => {
			await setData(page, '<p>abc</p>');
			await selectBlockRange(page, 0, 1, 3);
			await executeEditor(page, 'toggleTrackChanges', { enabled: true });
			await page.keyboard.type('X');
			await flushEditorCommands(page);

			const suggestions = await readTrackChangesSuggestions(page);
			const insertion = suggestions.find(suggestion => suggestion.type === 'insertion');
			const deletion = suggestions.find(suggestion => suggestion.type === 'deletion');
			expect(insertion, JSON.stringify({ data: await getData(page), suggestions })).toBeTruthy();
			expect(deletion, JSON.stringify({ data: await getData(page), suggestions })).toBeTruthy();
			expect(insertion?.conflictsWith).toContain(deletion?.id);
			expect(deletion?.conflictsWith).toContain(insertion?.id);
			await executeEditor(page, 'acceptSuggestion', { suggestionId: insertion!.id });
			await expect.poll(() => getData(page)).toBe('<p>aX</p>');

			await setData(page, '<p>abc</p>');
			await selectBlockRange(page, 0, 1, 3);
			await executeEditor(page, 'toggleTrackChanges', { enabled: true });
			await page.keyboard.type('Y');
			await flushEditorCommands(page);
			const rejectSuggestions = await readTrackChangesSuggestions(page);
			const replacement = rejectSuggestions.find(
				suggestion => suggestion.type === 'insertion' && suggestion.proposedText === 'Y',
			);
			expect(
				replacement,
				JSON.stringify({ data: await getData(page), suggestions: rejectSuggestions }),
			).toBeTruthy();
			await executeEditor(page, 'rejectSuggestion', { suggestionId: replacement!.id });
			await expect.poll(() => getData(page)).toBe('<p>abc</p>');
		},
	},
	{
		id: 'revision-history-diff-restore',
		phase: 'P14',
		slice: 'S04',
		title: 'revision history saves named snapshots, compares, and restores',
		run: async page => {
			await setData(page, '<p>Draft one</p>');
			await executeEditor(page, 'saveRevision', {
				id: 'rev-a',
				name: 'Draft A',
				createdAt: '2026-06-18T00:00:00.000Z',
			});
			await setData(page, '<p>Draft one plus two</p>');
			await executeEditor(page, 'saveRevision', {
				id: 'rev-b',
				name: 'Draft B',
				createdAt: '2026-06-18T00:01:00.000Z',
			});
			await executeEditor(page, 'compareRevisions', { fromRevisionId: 'rev-a', toRevisionId: 'rev-b' });

			await expect(page.locator('#editor-clone-revision-history-panel .ck-revision-history__revision')).toHaveCount(
				2,
			);
			await expect(
				page.locator('#editor-clone-revision-history-panel .ck-revision-history__revision').first(),
			).toContainText('Draft A');
			await expect(
				page.locator('#editor-clone-revision-history-panel .ck-revision-history__revision').nth(1),
			).toContainText('Draft B');
			await expect(page.locator('#editor-clone-revision-history-panel .ck-revision-history__diff')).toContainText(
				'Draft A',
			);

			await executeEditor(page, 'restoreRevision', { revisionId: 'rev-a' });
			await expect.poll(() => getData(page)).toBe('<p>Draft one</p>');
		},
	},
	{
		id: 'mentions-create-collaboration-thread',
		phase: 'P14',
		slice: 'S05',
		title: 'mentions use async feeds and create notification comment threads',
		run: async page => {
			await setData(page, '<p>Hello </p>');
			await setSelectionInBlock(page, 0, 'end');
			await editable(page).click();
			await page.keyboard.type('@al');
			await expect(page.locator('.ck-mention-contextual .ck-mention-suggestions__item')).toContainText('@Alice');
			await page.keyboard.press('Enter');
			await flushEditorCommands(page);

			await expect(page.locator('span.mention[data-mention-id="alice"]')).toHaveCount(1);
			await expect(page.locator('#editor-clone-comments-panel .ck-comment-thread')).toContainText(
				'Mention notification for @Alice',
			);
			const notifications = await page.evaluate(
				() =>
					(
						window as Window & {
							__editorClonePhase14?: { mentionNotifications: readonly unknown[] };
						}
					).__editorClonePhase14?.mentionNotifications ?? [],
			);
			expect(notifications).toEqual([expect.objectContaining({ mentionId: 'alice', hasThread: true })]);
			const data = await getData(page);
			expect(data).toContain('data-mention-id="alice"');
			expect(data).toContain('<comment-start');
		},
	},
];

const stateA: AsyncCollaborationState = {
	documentId: 'doc-1',
	clientId: 'alice',
	baseVersion: 3,
	savedAt: '2026-06-18T00:00:00.000Z',
	comments: [
		{
			id: 'thread-1',
			comments: [
				{
					id: 'c1',
					body: 'Please review',
					author: { id: 'alice', name: 'Alice' },
					createdAt: '2026-06-18T00:00:00.000Z',
				},
			],
			resolved: false,
			createdAt: '2026-06-18T00:00:00.000Z',
			updatedAt: '2026-06-18T00:00:00.000Z',
		},
	],
	suggestions: [
		{
			id: 'suggestion-1',
			type: 'insertion',
			status: 'pending',
			proposedText: 'hello',
			createdAt: '2026-06-18T00:00:00.000Z',
			updatedAt: '2026-06-18T00:00:00.000Z',
		},
	],
	revisions: [
		{
			id: 'revision-1',
			name: 'Base',
			data: '<p>A</p>',
			createdAt: '2026-06-18T00:00:00.000Z',
			updatedAt: '2026-06-18T00:00:00.000Z',
		},
	],
};

const stateAComment = stateA.comments?.[0];
if (!stateAComment) throw new Error('P14 async fixture requires one base comment thread.');
const stateASuggestion = stateA.suggestions?.[0];
if (!stateASuggestion) throw new Error('P14 async fixture requires one base suggestion.');

const stateB: AsyncCollaborationState = {
	...stateA,
	clientId: 'bob',
	baseVersion: 4,
	savedAt: '2026-06-18T00:01:00.000Z',
	comments: [
		{
			...stateAComment,
			resolved: true,
			updatedAt: '2026-06-18T00:01:00.000Z',
			comments: [
				...(stateAComment.comments ?? []),
				{
					id: 'c2',
					body: 'Approved',
					author: { id: 'bob', name: 'Bob' },
					createdAt: '2026-06-18T00:01:00.000Z',
				},
			],
		},
	],
	suggestions: [{ ...stateASuggestion, status: 'accepted', updatedAt: '2026-06-18T00:01:00.000Z' }],
};

test.describe(`P14 browser feature matrix (${P14_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P14_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P14_FEATURE_ROUNDS);
		for (const probe of P14_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await bootPhase14Editor(page);
				await probe.run(page);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});

test.describe(`P14 async collaboration envelope matrix (${P14_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P14_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P14_FEATURE_ROUNDS);
		test(`P14/S06/async-envelope-merge - async offline state saves and merges${suffix}`, () => {
			const primary = saveAsyncCollaborationData('<p>Primary</p>', stateA);
			const incoming = saveAsyncCollaborationData('<p>Incoming</p>', stateB);
			const merged = mergeAsyncCollaborationData(primary, incoming);
			const extracted = extractAsyncCollaborationData(merged.data);

			expect(merged.primaryData).toBe('<p>Primary</p>');
			expect(merged.incomingData).toBe('<p>Incoming</p>');
			expect(merged.state.baseVersion).toBe(4);
			expect(merged.state.comments[0]?.comments).toHaveLength(2);
			expect(merged.state.comments[0]?.resolved).toBe(true);
			expect(merged.state.suggestions[0]?.status).toBe('accepted');
			expect(extracted.states).toHaveLength(1);
			expect(extracted.data).toBe('<p>Primary</p>');
		});
	}
});
