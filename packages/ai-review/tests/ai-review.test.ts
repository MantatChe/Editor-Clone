// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type { AiMessage, AiProvider, TextChunk } from '@editor-clone/ai-core';
import { model } from '@editor-clone/engine';
import { CommentsEditing } from '@editor-clone/comments';
import { TrackChangesEditing } from '@editor-clone/track-changes';
import {
	AI_REVIEW_ACCEPT_COMMAND,
	AI_REVIEW_REJECT_COMMAND,
	AI_REVIEW_RUN_COMMAND,
	buildAiReviewPrompt,
	parseAiReviewResponse,
} from '../src/index.js';
import type { AiReviewSessionSnapshot } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function providerFromText(text: string, onPrompt?: (prompt: readonly AiMessage[]) => void): AiProvider {
	return {
		async *generate(prompt): AsyncIterable<TextChunk> {
			onPrompt?.(prompt as readonly AiMessage[]);
			yield { text };
		},
	};
}

function paragraphText(editor: TestEditor): string {
	const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
	let text = '';
	for (const child of paragraph.getChildren()) {
		if (child instanceof model.Text) text += child.data;
	}
	return text;
}

function issueJson(originalText = 'Ths', suggestedText = 'This'): string {
	return JSON.stringify({
		issues: [
			{
				category: 'grammar',
				severity: 'high',
				originalText,
				suggestedText,
				comment: 'Fix the typo.',
			},
		],
	});
}

describe('AiReviewEditing', () => {
	it('scans the document and surfaces issues through track changes and comments', async () => {
		const prompts: readonly AiMessage[][] = [];
		const onChange = vi.fn();
		const editor = await TestEditor.create({
			initialData: '<p>Ths text is unclear.</p>',
			aiReview: { provider: providerFromText(issueJson(), onPrompt => prompts.push(onPrompt)), onChange },
		});

		const snapshot = (await editor.execute(AI_REVIEW_RUN_COMMAND)) as AiReviewSessionSnapshot;

		expect(prompts[0]![0]).toMatchObject({ role: 'system' });
		expect(prompts[0]![1]!.content).toContain('<p>Ths text is unclear.</p>');
		expect(snapshot).toMatchObject({ state: 'done' });
		expect(snapshot.issues[0]).toMatchObject({
			category: 'grammar',
			severity: 'high',
			status: 'pending',
			suggestionIds: expect.arrayContaining([expect.stringContaining('replacement')]),
		});
		expect(snapshot.issues[0]!.suggestionIds).toHaveLength(2);
		expect(editor.getData()).toContain('<suggestion-start');
		expect(editor.getData()).toContain('<comment-start');
		expect(paragraphText(editor)).toBe('ThisThs text is unclear.');

		const trackChanges = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		const comments = editor.plugins.get('CommentsEditing') as CommentsEditing;
		expect(trackChanges.repository.pendingSuggestions).toHaveLength(2);
		expect(comments.repository.threads[0]?.comments[0]?.body).toContain('Fix the typo.');
		expect(onChange).toHaveBeenCalled();
		await editor.destroy();
	});

	it('accepts a review issue by keeping the replacement and removing the original text', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Ths text is unclear.</p>',
			aiReview: { provider: providerFromText(issueJson()) },
		});
		const snapshot = (await editor.execute(AI_REVIEW_RUN_COMMAND)) as AiReviewSessionSnapshot;

		const accepted = editor.execute(AI_REVIEW_ACCEPT_COMMAND, {
			issueId: snapshot.issues[0]!.id,
		}) as AiReviewSessionSnapshot;

		expect(accepted.issues[0]).toMatchObject({ status: 'accepted' });
		expect(paragraphText(editor)).toBe('This text is unclear.');
		expect(editor.getData()).not.toContain('<suggestion-start');
		await editor.destroy();
	});

	it('rejects a review issue by removing the replacement and keeping the original text', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Ths text is unclear.</p>',
			aiReview: { provider: providerFromText(issueJson()) },
		});
		const snapshot = (await editor.execute(AI_REVIEW_RUN_COMMAND)) as AiReviewSessionSnapshot;

		const rejected = editor.execute(AI_REVIEW_REJECT_COMMAND, {
			issueId: snapshot.issues[0]!.id,
		}) as AiReviewSessionSnapshot;

		expect(rejected.issues[0]).toMatchObject({ status: 'rejected' });
		expect(paragraphText(editor)).toBe('Ths text is unclear.');
		expect(editor.getData()).not.toContain('<suggestion-start');
		await editor.destroy();
	});

	it('marks unmatched provider issues as skipped instead of creating orphaned markers', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Clean sentence.</p>',
			aiReview: { provider: providerFromText(issueJson('missing text', 'replacement')) },
		});

		const snapshot = (await editor.execute(AI_REVIEW_RUN_COMMAND)) as AiReviewSessionSnapshot;

		expect(snapshot.issues[0]).toMatchObject({ status: 'skipped', reason: 'original text not found' });
		expect(editor.getData()).toBe('<p>Clean sentence.</p>');
		await editor.destroy();
	});
});

describe('AI review utilities', () => {
	it('parses fenced JSON responses and normalizes issue aliases', () => {
		expect(
			parseAiReviewResponse(
				'```json\n{"issues":[{"type":"style","quote":"very very","replacement":"very","reason":"Tighten."}]}\n```',
			),
		).toEqual([
			{
				id: 'ai-review-issue-1',
				category: 'style',
				severity: 'medium',
				originalText: 'very very',
				suggestedText: 'very',
				comment: 'Tighten.',
			},
		]);
	});

	it('builds a provider-neutral JSON-only review prompt', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello</p>' });
		const prompt = buildAiReviewPrompt({ editor, data: editor.getData(), maxIssues: 3 });
		expect(prompt[0]).toMatchObject({ role: 'system' });
		expect(prompt[1]!.content).toContain('Return at most 3 issues.');
		expect(prompt[1]!.content).toContain('<p>Hello</p>');
		await editor.destroy();
	});
});
