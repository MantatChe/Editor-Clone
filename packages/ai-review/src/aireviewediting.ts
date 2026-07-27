// SPDX-License-Identifier: MIT

import { CommentsEditing } from '@editor-clone/comments';
import { Plugin } from '@editor-clone/core';
import type { AiGenerateOptions, AiProvider } from '@editor-clone/ai-core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	TrackChangesEditing,
	suggestionMarkerName,
	type Suggestion,
	type SuggestionUser,
} from '@editor-clone/track-changes';
import {
	AI_REVIEW_ACCEPT_COMMAND,
	AI_REVIEW_REJECT_COMMAND,
	AI_REVIEW_RUN_COMMAND,
	DEFAULT_AI_REVIEW_MAX_ISSUES,
	DEFAULT_AI_REVIEW_SYSTEM_PROMPT,
	DEFAULT_AI_REVIEW_USER,
} from './constants.js';
import AiReviewAcceptCommand from './aireviewacceptcommand.js';
import AiReviewRejectCommand from './aireviewrejectcommand.js';
import AiReviewRunCommand from './aireviewruncommand.js';
import { AiReviewSession } from './aireviewsession.js';
import { parseAiReviewResponse } from './parser.js';
import { buildAiReviewPrompt } from './prompt.js';
import { findReviewRangeByQuote } from './textrange.js';
import type {
	AiReviewConfig,
	AiReviewIssue,
	AiReviewIssueInput,
	AiReviewResolveOptions,
	AiReviewRunOptions,
	AiReviewSessionSnapshot,
	AiReviewUser,
} from './types.js';

/** Coordinates AI review requests and materializes review issues as comments plus suggestions. */
export default class AiReviewEditing extends Plugin {
	static override readonly pluginName = 'AiReviewEditing';
	static override readonly requires = [ParagraphEditing, TrackChangesEditing, CommentsEditing];

	readonly session = new AiReviewSession('ai-review-session');

	override init(): void {
		this.editor.config.define({
			aiReview: {
				provider: undefined,
				systemPrompt: DEFAULT_AI_REVIEW_SYSTEM_PROMPT,
				streamOptions: undefined,
				maxIssues: DEFAULT_AI_REVIEW_MAX_ISSUES,
				currentUser: DEFAULT_AI_REVIEW_USER,
				onChange: undefined,
			} satisfies AiReviewConfig,
		});
		this.editor.addCommand(AI_REVIEW_RUN_COMMAND, new AiReviewRunCommand());
		this.editor.addCommand(AI_REVIEW_ACCEPT_COMMAND, new AiReviewAcceptCommand());
		this.editor.addCommand(AI_REVIEW_REJECT_COMMAND, new AiReviewRejectCommand());
		this.listenTo(this.session, 'update', (_info, snapshot) => {
			this._notifyChange(snapshot as AiReviewSessionSnapshot);
			this.editor.commands.get(AI_REVIEW_RUN_COMMAND)?.refresh();
			this.editor.commands.get(AI_REVIEW_ACCEPT_COMMAND)?.refresh();
			this.editor.commands.get(AI_REVIEW_REJECT_COMMAND)?.refresh();
		});
	}

	async runReview(options: AiReviewRunOptions = {}): Promise<AiReviewSessionSnapshot> {
		const config = this._readConfig();
		const provider = options.provider ?? config.provider;
		if (!provider) throw new Error('AI review requires an AiProvider');
		if (this.session.state === 'running') throw new Error('AI review is already running');

		this.session.start();
		try {
			const maxIssues = Math.max(
				1,
				Math.floor(options.maxIssues ?? config.maxIssues ?? DEFAULT_AI_REVIEW_MAX_ISSUES),
			);
			const rawResponse = await this._requestReview(provider, {
				systemPrompt: options.systemPrompt ?? config.systemPrompt,
				maxIssues,
				options: { ...(config.streamOptions ?? {}), ...(options.options ?? {}) },
			});
			this.session.setRawResponse(rawResponse);
			const user = options.currentUser ?? config.currentUser ?? DEFAULT_AI_REVIEW_USER;
			const usedIds = new Set<string>();
			for (const input of parseAiReviewResponse(rawResponse).slice(0, maxIssues)) {
				this.session.addIssue(this._materializeIssue(input, user, usedIds));
			}
			this.session.complete();
			this.fire('review:done', this.session.snapshot());
			return this.session.snapshot();
		} catch (error) {
			this.session.fail(error);
			this.fire('review:failed', this.session.snapshot(), error);
			throw error;
		}
	}

	acceptReviewIssue(options: AiReviewResolveOptions = {}): AiReviewSessionSnapshot {
		for (const issue of this._resolveTargetIssues(options.issueId)) {
			for (const suggestionId of issue.suggestionIds) {
				this.editor.execute('acceptSuggestion', { suggestionId, resolveConflicts: false });
			}
			if (issue.commentThreadId) this.editor.execute('resolveCommentThread', { threadId: issue.commentThreadId });
			this.session.updateIssue(issue.id, 'accepted', 'accepted');
			this.fire('issue:accepted', issue);
		}
		return this.session.snapshot();
	}

	rejectReviewIssue(options: AiReviewResolveOptions = {}): AiReviewSessionSnapshot {
		for (const issue of this._resolveTargetIssues(options.issueId)) {
			for (const suggestionId of issue.suggestionIds) {
				this.editor.execute('rejectSuggestion', { suggestionId, resolution: 'ai-review rejected' });
			}
			if (issue.commentThreadId) this.editor.execute('resolveCommentThread', { threadId: issue.commentThreadId });
			this.session.updateIssue(issue.id, 'rejected', 'rejected');
			this.fire('issue:rejected', issue);
		}
		return this.session.snapshot();
	}

	private async _requestReview(
		provider: AiProvider,
		options: { readonly systemPrompt?: string; readonly maxIssues: number; readonly options: AiGenerateOptions },
	): Promise<string> {
		const prompt = buildAiReviewPrompt({
			editor: this.editor,
			data: this.editor.getData(),
			maxIssues: options.maxIssues,
			systemPrompt: options.systemPrompt,
		});
		let text = '';
		this.fire('review:start', this.session.snapshot());
		for await (const chunk of provider.generate(prompt, options.options)) {
			if (chunk.done || !chunk.text) continue;
			text += chunk.text;
			this.fire('review:chunk', chunk, text);
		}
		return text;
	}

	private _materializeIssue(
		input: AiReviewIssueInput,
		user: Partial<AiReviewUser>,
		usedIds: Set<string>,
	): AiReviewIssue {
		const id = uniqueReviewId(input.id ?? input.originalText, usedIds);
		const range = findReviewRangeByQuote(this.editor, input.originalText);
		if (!range) {
			return this._issueFromInput(input, id, 'skipped', [], undefined, 'original text not found');
		}

		const suggestionIds: string[] = [];
		let commentRange = range;
		if (input.suggestedText && input.suggestedText !== input.originalText) {
			const insertionId = `${id}-replacement`;
			const insertion = this.editor.execute('suggestInsertion', {
				id: insertionId,
				text: input.suggestedText,
				range,
				replaceSelection: true,
				author: user as Partial<SuggestionUser>,
			}) as Suggestion | null;
			if (insertion) {
				suggestionIds.push(insertion.id);
				const deletionId = `${insertion.id}-delete`;
				if (this.editor.model.markers.has(suggestionMarkerName(deletionId))) suggestionIds.push(deletionId);
				commentRange = this.editor.model.markers.get(suggestionMarkerName(deletionId))?.getRange() ?? range;
			}
		}

		const commentThreadId = `${id}-comment`;
		this.editor.execute('addCommentThread', {
			id: commentThreadId,
			body: formatIssueComment(input),
			range: commentRange,
			author: user,
		});

		return this._issueFromInput(input, id, 'pending', suggestionIds, commentThreadId);
	}

	private _issueFromInput(
		input: AiReviewIssueInput,
		id: string,
		status: AiReviewIssue['status'],
		suggestionIds: readonly string[],
		commentThreadId?: string,
		reason?: string,
	): AiReviewIssue {
		return {
			...input,
			id,
			category: input.category ?? 'clarity',
			severity: input.severity ?? 'medium',
			status,
			suggestionIds,
			commentThreadId,
			reason,
		};
	}

	private _resolveTargetIssues(issueId: string | undefined): readonly AiReviewIssue[] {
		if (issueId) {
			const issue = this.session.getIssue(issueId);
			return issue && issue.status === 'pending' ? [issue] : [];
		}
		return this.session.issues.filter(issue => issue.status === 'pending');
	}

	private _readConfig(): AiReviewConfig {
		return (this.editor.config.get('aiReview') as AiReviewConfig | undefined) ?? {};
	}

	private _notifyChange(snapshot: AiReviewSessionSnapshot): void {
		this._readConfig().onChange?.(snapshot);
	}
}

function formatIssueComment(issue: AiReviewIssueInput): string {
	const parts = [`${issue.category ?? 'clarity'} review (${issue.severity ?? 'medium'}).`];
	if (issue.comment) parts.push(issue.comment);
	if (issue.suggestedText) parts.push(`Suggested replacement: ${issue.suggestedText}`);
	return parts.join('\n');
}

function uniqueReviewId(seed: string, used: Set<string>): string {
	const base = normalizeReviewId(seed);
	let candidate = base;
	let suffix = 2;
	while (used.has(candidate)) candidate = `${base}-${suffix++}`;
	used.add(candidate);
	return candidate;
}

function normalizeReviewId(seed: string): string {
	const normalized = seed
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9._-]+/giu, '-')
		.replace(/^-+|-+$/gu, '')
		.slice(0, 64);
	return normalized || `ai-review-${Date.now()}`;
}
