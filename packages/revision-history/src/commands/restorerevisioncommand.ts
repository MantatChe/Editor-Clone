// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { Revision, RevisionRestoreOptions } from '../types.js';

export default class RestoreRevisionCommand extends Command {
	constructor(private readonly _restore: (options: RevisionRestoreOptions) => Revision | null) {
		super();
	}

	override execute(options: RevisionRestoreOptions): Revision | null {
		return this._restore(options);
	}
}
