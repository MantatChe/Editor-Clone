// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { Suggestion } from '../types.js';

export interface AcceptAllSuggestionsCommandOptions {
	readonly suggestionIds?: readonly string[];
}

export default class AcceptAllSuggestionsCommand extends Command {
	constructor(
		private readonly _acceptAllSuggestions: (
			options?: AcceptAllSuggestionsCommandOptions,
		) => readonly Suggestion[],
	) {
		super();
	}

	override execute(options: AcceptAllSuggestionsCommandOptions = {}): readonly Suggestion[] {
		return this._acceptAllSuggestions(options);
	}
}
