// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { Suggestion } from '../types.js';

export interface RejectSuggestionCommandOptions {
	readonly suggestionId: string;
	readonly resolution?: string;
}

export default class RejectSuggestionCommand extends Command {
	constructor(private readonly _rejectSuggestion: (options: RejectSuggestionCommandOptions) => Suggestion | null) {
		super();
	}

	override execute(options: RejectSuggestionCommandOptions): Suggestion | null {
		return this._rejectSuggestion(options);
	}
}
