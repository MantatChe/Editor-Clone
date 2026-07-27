// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type ContentMinimapController from './minimapcontroller.js';

/** Toggles the content minimap sidebar visibility. */
export default class ContentMinimapCommand extends Command {
	constructor(private readonly _controller: ContentMinimapController) {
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
