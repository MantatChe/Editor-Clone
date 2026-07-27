// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';

export interface ToggleTrackChangesCommandOptions {
	readonly enabled?: boolean;
}

export default class ToggleTrackChangesCommand extends Command {
	constructor(private readonly _setEnabled: (enabled: boolean) => void) {
		super();
	}

	override execute(options: ToggleTrackChangesCommandOptions = {}): boolean {
		const next = options.enabled ?? !(this.value === true);
		this._setEnabled(next);
		this.set('value', next);
		return next;
	}
}
