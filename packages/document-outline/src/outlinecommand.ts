// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type DocumentOutlineController from './outlinecontroller.js';

/** Toggles the document outline sidebar visibility. */
export default class DocumentOutlineCommand extends Command {
	constructor(private readonly _controller: DocumentOutlineController) {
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
