// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { Suggestion } from '../types.js';

export interface AcceptSuggestionCommandOptions {
	readonly suggestionId: string;
	readonly resolveConflicts?: boolean;
}

export default class AcceptSuggestionCommand extends Command {
	constructor(private readonly _acceptSuggestion: (options: AcceptSuggestionCommandOptions) => Suggestion | null) {
		super();
	}

	override execute(options: AcceptSuggestionCommandOptions): Suggestion | null {
		return this._acceptSuggestion(options);
	}
}
