// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type InvisibleCharactersController from './invisiblecharacterscontroller.js';

/** Toggles invisible-character overlays in the editing view. */
export default class InvisibleCharactersCommand extends Command {
	constructor(private readonly _controller: InvisibleCharactersController) {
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
