// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type ShowBlocksController from './showblockscontroller.js';

/** Toggles semantic block label overlays in the editing view. */
export default class ShowBlocksCommand extends Command {
	private _sourceEditingCommand: Command | null = null;

	constructor(private readonly _controller: ShowBlocksController) {
		super();
	}

	connectSourceEditingCommand(command: Command): void {
		this._sourceEditingCommand = command;
		this.refresh();
	}

	override execute(): void {
		if (!this.isEnabled) return;
		if (this._isSourceEditingActive()) return;
		this._controller.toggle();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		return !this._isSourceEditingActive();
	}

	protected _getValue(): boolean {
		return !this._isSourceEditingActive() && this._controller.isVisible;
	}

	private _isSourceEditingActive(): boolean {
		return this._sourceEditingCommand?.value === true;
	}
}
