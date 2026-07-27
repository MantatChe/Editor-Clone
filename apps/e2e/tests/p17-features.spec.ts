// SPDX-License-Identifier: MIT

import { expect, type Page, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	expectEditorHtmlIsParseable,
	getData,
	selectBlockRange,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';
import { clickPointerCenter } from './helpers/toolbar-pointer.js';

const P17_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P17_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);
const P17_DEMO = `${CLASSIC_DEMO}?probes=1&p17Panels=1`;

interface P17State {
	readonly quickActionPrompts: Array<{ readonly prompt: unknown; readonly options: unknown }>;
	readonly chatPrompts: Array<{ readonly prompt: unknown; readonly options: unknown }>;
	readonly reviewPrompts: Array<{ readonly prompt: unknown; readonly options: unknown }>;
	readonly translatePrompts: Array<{ readonly prompt: unknown; readonly options: unknown }>;
	readonly chatSnapshots: unknown[];
	readonly reviewSnapshots: unknown[];
	readonly translateSnapshots: unknown[];
}

interface AiReviewSnapshot {
	readonly state: string;
	readonly issues: Array<{
		readonly id: string;
		readonly status: string;
		readonly category?: string;
		readonly severity?: string;
		readonly suggestionIds?: readonly string[];
		readonly commentThreadId?: string;
	}>;
}

interface AiTranslateSnapshot {
	readonly state: string;
	readonly scope?: string;
	readonly targetLanguage?: string;
	readonly segments: Array<{ readonly id: string; readonly status: string; readonly translatedText?: string }>;
}

interface P17BrowserProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
}

async function bootPhase17Editor(page: Page): Promise<void> {
	await waitForClassicEditor(page, P17_DEMO);
	await expect(page.locator('#editor-clone-ai-quick-actions-panel .ck-ai-quick-actions')).toHaveCount(1);
	await expect(page.locator('#editor-clone-ai-chat-panel .ck-ai-chat-sidebar')).toHaveCount(1);
}

async function executeEditor<T>(page: Page, command: string, payload?: unknown): Promise<T> {
	return page.evaluate(
		([name, options]) => {
			const editor = (
				window as unknown as Window & { editor: { execute: (command: string, value?: unknown) => unknown } }
			).editor;
			return editor.execute(name as string, options);
		},
		[command, payload],
	) as Promise<T>;
}

async function phase17State(page: Page): Promise<P17State> {
	return page.evaluate(() => (window as unknown as Window & { __editorClonePhase17?: P17State }).__editorClonePhase17!);
}

export const P17_BROWSER_MATRIX: readonly P17BrowserProbe[] = [
	{
		id: 'quick-actions-command-selection-preview',
		phase: 'P17',
		slice: 'S01+S02',
		title: 'AI quick action command replaces selected text through a provider-neutral stream and records prompt context',
		run: async page => {
			await setData(page, '<p>Hello unclear sentence</p>');
			await selectBlockRange(page, 0, 6, 22);

			await executeEditor(page, 'aiQuickAction', { actionId: 'simplify' });

			await expect.poll(() => getData(page)).toBe('<p>Hello clearer selection</p>');
			await expect
				.poll(() => page.locator('#editor-clone-ai-quick-actions-panel .ck-ai-quick-actions__preview ins').count())
				.toBeGreaterThan(0);
			await expect
				.poll(() => page.locator('#editor-clone-ai-quick-actions-panel .ck-ai-quick-actions__preview del').count())
				.toBeGreaterThan(0);
			const state = await phase17State(page);
			expect(state.quickActionPrompts).toHaveLength(1);
			expect(String(state.quickActionPrompts[0]?.prompt)).toContain('unclear sentence');
		},
	},
	{
		id: 'quick-actions-ui-reject-restores-selection',
		phase: 'P17',
		slice: 'S02',
		title: 'AI quick actions panel executes from a real selection and can reject the streamed replacement',
		run: async page => {
			await setData(page, '<p>Draft phrase</p>');
			await selectBlockRange(page, 0, 0, 5);
			const panel = page.locator('#editor-clone-ai-quick-actions-panel .ck-ai-quick-actions');
			const translate = panel.locator('button[data-action-id="translate"]');

			if (!(await translate.isVisible()))
				await clickPointerCenter(page, panel.locator('.ck-ai-quick-actions__trigger'));
			await expect(translate).toBeVisible();
			await clickPointerCenter(page, translate);
			await expect.poll(() => panel.locator('.ck-ai-quick-actions__preview ins').count()).toBeGreaterThan(0);
			await expect.poll(() => panel.locator('.ck-ai-quick-actions__preview del').count()).toBeGreaterThan(0);
			await expect.poll(() => getData(page)).toBe('<p>clearer selection phrase</p>');
			await panel.locator('.ck-ai-quick-actions__reject').click();

			await expect.poll(() => getData(page)).toBe('<p>Draft phrase</p>');
		},
	},
	{
		id: 'ai-chat-sidebar-send-and-insert',
		phase: 'P17',
		slice: 'S03',
		title: 'AI chat sidebar streams a response and inserts escaped assistant text at the caret',
		run: async page => {
			await setData(page, '<p>Hello </p>');
			await editable(page).click();
			const sidebar = page.locator('#editor-clone-ai-chat-panel .ck-ai-chat-sidebar');

			await sidebar.locator('.ck-ai-chat__input').fill('Continue this sentence.');
			await sidebar.locator('.ck-ai-chat__form').evaluate((form: HTMLFormElement) => {
				form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
			});
			await expect(sidebar.locator('.ck-ai-chat-message--assistant')).toContainText('Assistant response');
			await sidebar.locator('.ck-ai-chat__insert-latest').click();

			await expect.poll(() => getData(page)).toBe('<p>Hello Assistant response</p>');
			const state = await phase17State(page);
			expect(state.chatPrompts).toHaveLength(1);
			expect(JSON.stringify(state.chatPrompts[0]?.prompt)).toContain('Continue this sentence.');
			expect(state.chatSnapshots.length).toBeGreaterThan(0);
		},
	},
	{
		id: 'ai-chat-shortcut-selection-context',
		phase: 'P17',
		slice: 'S04',
		title: 'AI chat shortcut uses selected text and editor context before hiding shortcuts',
		run: async page => {
			await setData(page, '<p>Hello selected world</p>');
			await selectBlockRange(page, 0, 6, 14);
			const sidebar = page.locator('#editor-clone-ai-chat-panel .ck-ai-chat-sidebar');

			await expect(sidebar.locator('.ck-ai-chat__shortcuts')).toBeVisible();
			await clickPointerCenter(page, sidebar.locator('button[data-shortcut-id="outlineCustom"]'));
			await expect(sidebar.locator('.ck-ai-chat-message--assistant')).toContainText('Outline result');
			await expect(sidebar.locator('.ck-ai-chat__shortcuts')).toBeHidden();

			const state = await phase17State(page);
			expect(JSON.stringify(state.chatPrompts[0]?.prompt)).toContain('selected');
			expect(JSON.stringify(state.chatPrompts[0]?.prompt)).toContain('<p>Hello selected world</p>');
		},
	},
	{
		id: 'ai-review-run-accept',
		phase: 'P17',
		slice: 'S05',
		title: 'AI review materializes a provider issue through comments plus track changes and accepts it',
		run: async page => {
			await setData(page, '<p>Ths text is unclear.</p>');

			const snapshot = await executeEditor<AiReviewSnapshot>(page, 'aiReviewRun', { maxIssues: 3 });

			expect(snapshot).toMatchObject({ state: 'done' });
			expect(snapshot.issues).toHaveLength(1);
			expect(snapshot.issues[0]).toMatchObject({
				status: 'pending',
				category: 'grammar',
				severity: 'high',
			});
			expect(snapshot.issues[0]!.suggestionIds?.length).toBeGreaterThanOrEqual(2);
			expect(snapshot.issues[0]!.commentThreadId).toBeTruthy();
			expect(await getData(page)).toContain('<suggestion-start');
			expect(await getData(page)).toContain('<comment-start');

			await executeEditor(page, 'aiReviewAccept', { issueId: snapshot.issues[0]!.id });

			await expect.poll(() => getData(page)).toBe('<p>This text is unclear.</p>');
			const state = await phase17State(page);
			expect(JSON.stringify(state.reviewPrompts[0]?.prompt)).toContain('<p>Ths text is unclear.</p>');
			expect(state.reviewSnapshots.length).toBeGreaterThan(0);
		},
	},
	{
		id: 'ai-review-run-reject',
		phase: 'P17',
		slice: 'S05',
		title: 'AI review can reject a pending provider issue and keep the original text',
		run: async page => {
			await setData(page, '<p>Ths text is unclear.</p>');

			const snapshot = await executeEditor<AiReviewSnapshot>(page, 'aiReviewRun', { maxIssues: 3 });
			expect(snapshot.issues[0]).toMatchObject({ status: 'pending' });

			await executeEditor(page, 'aiReviewReject', { issueId: snapshot.issues[0]!.id });

			await expect.poll(() => getData(page)).toBe('<p>Ths text is unclear.</p>');
			const state = await phase17State(page);
			expect(state.reviewPrompts).toHaveLength(1);
			expect(state.reviewSnapshots.length).toBeGreaterThan(0);
		},
	},
	{
		id: 'ai-translate-document-accept',
		phase: 'P17',
		slice: 'S06',
		title: 'AI translate previews whole-document translations through track changes and accepts them',
		run: async page => {
			await setData(page, '<p>Hello world.</p><p>Good night.</p>');

			const snapshot = await executeEditor<AiTranslateSnapshot>(page, 'aiTranslateRun', {
				targetLanguage: 'French',
			});

			expect(snapshot).toMatchObject({ state: 'done', scope: 'document', targetLanguage: 'French' });
			expect(snapshot.segments.map(segment => segment.status)).toEqual(['pending', 'pending']);
			expect(await getData(page)).toContain('<suggestion-start');
			await executeEditor(page, 'aiTranslateAccept');

			await expect.poll(() => getData(page)).toBe('<p>Bonjour le monde.</p><p>Bonne nuit.</p>');
			const state = await phase17State(page);
			expect(JSON.stringify(state.translatePrompts[0]?.prompt)).toContain('Target language: French.');
			expect(state.translateSnapshots.length).toBeGreaterThan(0);
		},
	},
	{
		id: 'ai-translate-selection-reject',
		phase: 'P17',
		slice: 'S06',
		title: 'AI translate scopes to a non-collapsed selection and can reject the preview',
		run: async page => {
			await setData(page, '<p>Hello world.</p>');
			await selectBlockRange(page, 0, 0, 5);

			const snapshot = await executeEditor<AiTranslateSnapshot>(page, 'aiTranslateRun', {
				targetLanguage: 'French',
			});

			expect(snapshot).toMatchObject({ state: 'done', scope: 'selection' });
			expect(snapshot.segments).toHaveLength(1);
			expect(await getData(page)).toContain('<suggestion-start');
			await executeEditor(page, 'aiTranslateReject', { segmentId: snapshot.segments[0]?.id });

			await expect.poll(() => getData(page)).toBe('<p>Hello world.</p>');
		},
	},
];

test.describe(`P17 browser feature matrix (${P17_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P17_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P17_FEATURE_ROUNDS);
		for (const probe of P17_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await bootPhase17Editor(page);
				await probe.run(page);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});
