// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { model } from '@editor-clone/engine';
import type { Suggestion, SuggestionUser } from '../types.js';

export interface SuggestDeletionCommandOptions {
	readonly id?: string;
	readonly author?: Partial<SuggestionUser>;
	readonly createdAt?: string;
	readonly range?: model.Range;
	readonly direction?: 'backward' | 'forward';
}

export default class SuggestDeletionCommand extends Command {
	constructor(private readonly _suggestDeletion: (options: SuggestDeletionCommandOptions) => Suggestion | null) {
		super();
	}

	override execute(options: SuggestDeletionCommandOptions = {}): Suggestion | null {
		return this._suggestDeletion(options);
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor?.model.selection.getFirstRange());
	}
}
