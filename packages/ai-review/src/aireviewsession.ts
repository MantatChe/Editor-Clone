// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import type { AiReviewIssue, AiReviewIssueStatus, AiReviewSessionSnapshot, AiReviewSessionState } from './types.js';

export class AiReviewSession extends Observable {
	private _state: AiReviewSessionState = 'idle';
	private _issues: AiReviewIssue[] = [];
	private _rawResponse: string | undefined;
	private _error: unknown;

	constructor(readonly id: string) {
		super();
	}

	start(): void {
		this._state = 'running';
		this._issues = [];
		this._rawResponse = undefined;
		this._error = undefined;
		this._emit();
	}

	setRawResponse(rawResponse: string): void {
		this._rawResponse = rawResponse;
		this._emit();
	}

	addIssue(issue: AiReviewIssue): AiReviewIssue {
		this._issues = [...this._issues, issue];
		this._emit();
		return issue;
	}

	updateIssue(issueId: string, status: AiReviewIssueStatus, reason?: string): AiReviewIssue | null {
		let updated: AiReviewIssue | null = null;
		this._issues = this._issues.map(issue => {
			if (issue.id !== issueId) return issue;
			updated = { ...issue, status, reason: reason ?? issue.reason };
			return updated;
		});
		if (updated) this._emit();
		return updated;
	}

	complete(): void {
		this._state = 'done';
		this._emit();
	}

	fail(error: unknown): void {
		this._state = 'failed';
		this._error = error;
		this._emit();
	}

	getIssue(issueId: string): AiReviewIssue | null {
		return this._issues.find(issue => issue.id === issueId) ?? null;
	}

	get issues(): readonly AiReviewIssue[] {
		return this._issues;
	}

	get state(): AiReviewSessionState {
		return this._state;
	}

	snapshot(): AiReviewSessionSnapshot {
		return {
			id: this.id,
			state: this._state,
			issues: this._issues.map(issue => ({
				...issue,
				suggestionIds: [...issue.suggestionIds],
			})),
			rawResponse: this._rawResponse,
			error: this._error,
		};
	}

	private _emit(): void {
		this.set('state', this._state);
		this.set('issues', this._issues);
		this.fire('update', this.snapshot());
	}
}
