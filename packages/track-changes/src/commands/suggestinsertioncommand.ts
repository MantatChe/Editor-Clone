// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { model } from '@editor-clone/engine';
import type { Suggestion, SuggestionUser } from '../types.js';

export interface SuggestInsertionCommandOptions {
	readonly id?: string;
	readonly text: string;
	readonly author?: Partial<SuggestionUser>;
	readonly createdAt?: string;
	readonly range?: model.Range;
	readonly replaceSelection?: boolean;
}

export default class SuggestInsertionCommand extends Command {
	constructor(private readonly _suggestInsertion: (options: SuggestInsertionCommandOptions) => Suggestion | null) {
		super();
	}

	override execute(options: SuggestInsertionCommandOptions): Suggestion | null {
		return this._suggestInsertion(options);
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor?.model.selection.getFirstRange());
	}
}
