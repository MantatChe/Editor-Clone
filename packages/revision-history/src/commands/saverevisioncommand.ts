// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { Revision, RevisionSaveOptions } from '../types.js';

export default class SaveRevisionCommand extends Command {
	constructor(private readonly _save: (options: RevisionSaveOptions) => Revision) {
		super();
	}

	override execute(options: RevisionSaveOptions = {}): Revision {
		return this._save(options);
	}
}
