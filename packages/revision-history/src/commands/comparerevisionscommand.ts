// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { RevisionCompareOptions, RevisionDiffResult } from '../types.js';

export default class CompareRevisionsCommand extends Command {
	constructor(private readonly _compare: (options: RevisionCompareOptions) => RevisionDiffResult | null) {
		super();
	}

	override execute(options: RevisionCompareOptions): RevisionDiffResult | null {
		return this._compare(options);
	}
}
