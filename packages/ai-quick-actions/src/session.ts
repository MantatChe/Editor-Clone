// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import { diffText } from './diff.js';
import type {
	AiQuickActionDiffPart,
	AiQuickActionId,
	AiQuickActionSessionSnapshot,
	AiQuickActionSessionState,
} from './types.js';

export class AiQuickActionSession extends Observable {
	readonly id: string;
	readonly actionId: AiQuickActionId;
	readonly originalText: string;
	readonly markerName: string;

	private _replacementText = '';
	private _state: AiQuickActionSessionState = 'streaming';
	private _error: unknown;
	private _diff: readonly AiQuickActionDiffPart[];

	constructor(options: {
		readonly id: string;
		readonly actionId: AiQuickActionId;
		readonly originalText: string;
		readonly markerName: string;
	}) {
		super();
		this.id = options.id;
		this.actionId = options.actionId;
		this.originalText = options.originalText;
		this.markerName = options.markerName;
		this._diff = diffText(options.originalText, '');
		this.set('state', this._state);
		this.set('replacementText', this._replacementText);
		this.set('diff', this._diff);
	}

	append(text: string): void {
		if (!text) return;
		this._replacementText += text;
		this._diff = diffText(this.originalText, this._replacementText);
		this.set('replacementText', this._replacementText);
		this.set('diff', this._diff);
		this.fire('update', this.snapshot());
	}

	setState(state: AiQuickActionSessionState, error?: unknown): void {
		this._state = state;
		this._error = error;
		this.set('state', state);
		this.fire('update', this.snapshot());
	}

	snapshot(): AiQuickActionSessionSnapshot {
		return {
			id: this.id,
			actionId: this.actionId,
			state: this._state,
			originalText: this.originalText,
			replacementText: this._replacementText,
			diff: this._diff,
			markerName: this.markerName,
			error: this._error,
		};
	}

	get replacementText(): string {
		return this._replacementText;
	}

	get state(): AiQuickActionSessionState {
		return this._state;
	}

	get diff(): readonly AiQuickActionDiffPart[] {
		return this._diff;
	}
}
