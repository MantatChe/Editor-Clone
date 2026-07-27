// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type PaginationController from './paginationcontroller.js';

/** Toggles the visual pagination overlay in the editing view. */
export default class PaginationCommand extends Command {
	constructor(private readonly _controller: PaginationController) {
		super();
	}

	override execute(): void {
		if (!this.isEnabled) return;
		this._controller.toggle();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		return true;
	}

	protected _getValue(): boolean {
		return this._controller.isVisible;
	}
}
