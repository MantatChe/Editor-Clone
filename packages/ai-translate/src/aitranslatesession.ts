// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import type {
	AiTranslateScope,
	AiTranslateSegment,
	AiTranslateSegmentStatus,
	AiTranslateSessionSnapshot,
	AiTranslateSessionState,
} from './types.js';

export class AiTranslateSession extends Observable {
	private _state: AiTranslateSessionState = 'idle';
	private _segments: AiTranslateSegment[] = [];
	private _rawResponse: string | undefined;
	private _error: unknown;
	private _targetLanguage: string | undefined;
	private _sourceLanguage: string | undefined;
	private _scope: AiTranslateScope | undefined;

	constructor(readonly id: string) {
		super();
	}

	start(options: {
		readonly targetLanguage: string;
		readonly sourceLanguage?: string;
		readonly scope: AiTranslateScope;
	}): void {
		this._state = 'running';
		this._segments = [];
		this._rawResponse = undefined;
		this._error = undefined;
		this._targetLanguage = options.targetLanguage;
		this._sourceLanguage = options.sourceLanguage;
		this._scope = options.scope;
		this._emit();
	}

	setRawResponse(rawResponse: string): void {
		this._rawResponse = rawResponse;
		this._emit();
	}

	addSegment(segment: AiTranslateSegment): AiTranslateSegment {
		this._segments = [...this._segments, segment];
		this._emit();
		return segment;
	}

	updateSegment(segmentId: string, status: AiTranslateSegmentStatus, reason?: string): AiTranslateSegment | null {
		let updated: AiTranslateSegment | null = null;
		this._segments = this._segments.map(segment => {
			if (segment.id !== segmentId) return segment;
			updated = { ...segment, status, reason: reason ?? segment.reason };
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

	getSegment(segmentId: string): AiTranslateSegment | null {
		return this._segments.find(segment => segment.id === segmentId) ?? null;
	}

	get segments(): readonly AiTranslateSegment[] {
		return this._segments;
	}

	get state(): AiTranslateSessionState {
		return this._state;
	}

	snapshot(): AiTranslateSessionSnapshot {
		return {
			id: this.id,
			state: this._state,
			targetLanguage: this._targetLanguage,
			sourceLanguage: this._sourceLanguage,
			scope: this._scope,
			segments: this._segments.map(segment => ({
				...segment,
				suggestionIds: [...segment.suggestionIds],
			})),
			rawResponse: this._rawResponse,
			error: this._error,
		};
	}

	private _emit(): void {
		this.set('state', this._state);
		this.set('segments', this._segments);
		this.fire('update', this.snapshot());
	}
}
