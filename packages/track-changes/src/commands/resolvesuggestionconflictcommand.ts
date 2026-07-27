// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { Suggestion } from '../types.js';

export interface ResolveSuggestionConflictCommandOptions {
	readonly winnerId: string;
	readonly loserIds?: readonly string[];
}

export default class ResolveSuggestionConflictCommand extends Command {
	constructor(
		private readonly _resolveConflict: (options: ResolveSuggestionConflictCommandOptions) => Suggestion | null,
	) {
		super();
	}

	override execute(options: ResolveSuggestionConflictCommandOptions): Suggestion | null {
		return this._resolveConflict(options);
	}
}
