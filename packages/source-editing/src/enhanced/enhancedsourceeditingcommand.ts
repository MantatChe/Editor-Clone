// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type EnhancedSourceEditingController from './enhancedsourceeditingcontroller.js';

/** Opens or closes the enhanced source editing modal. */
export default class EnhancedSourceEditingCommand extends Command {
	constructor(private readonly _controller: EnhancedSourceEditingController) {
		super();
	}

	override execute(): void {
		if (!this.isEnabled) return;
		this._controller.toggle();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		return this._controller.hasHost;
	}

	protected _getValue(): boolean {
		return this._controller.isOpen;
	}
}
