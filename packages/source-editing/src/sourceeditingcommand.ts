// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type SourceEditingController from './sourceeditingcontroller.js';

/** Toggles plain textarea source editing for the current document. */
export default class SourceEditingCommand extends Command {
	constructor(
		private readonly _controller: SourceEditingController,
		private readonly _isFeatureEnabled: () => boolean = () => true,
	) {
		super();
	}

	override execute(): void {
		if (!this.isEnabled) return;
		this._controller.toggle();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		return this._isFeatureEnabled() && this._controller.hasHost;
	}

	protected _getValue(): boolean {
		return this._controller.isSourceMode;
	}
}
