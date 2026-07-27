// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type UndoEditing from './undoediting.js';

/**
 * Re-applies the last undone batch.
 */
export default class RedoCommand extends Command {
	private readonly _undoEditing: UndoEditing;

	constructor(undoEditing: UndoEditing) {
		super();
		this._undoEditing = undoEditing;
	}

	override execute(): void {
		this._undoEditing.redo();
		this.fire('revert');
	}

	protected _checkEnabled(): boolean {
		return this._undoEditing.canRedo();
	}
}
