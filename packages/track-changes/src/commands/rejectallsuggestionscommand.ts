// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { Suggestion } from '../types.js';

export interface RejectAllSuggestionsCommandOptions {
	readonly suggestionIds?: readonly string[];
	readonly resolution?: string;
}

export default class RejectAllSuggestionsCommand extends Command {
	constructor(
		private readonly _rejectAllSuggestions: (
			options?: RejectAllSuggestionsCommandOptions,
		) => readonly Suggestion[],
	) {
		super();
	}

	override execute(options: RejectAllSuggestionsCommandOptions = {}): readonly Suggestion[] {
		return this._rejectAllSuggestions(options);
	}
}
