// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type UndoEditing from './undoediting.js';

/**
 * Reverts the last undoable model batch.
 */
export default class UndoCommand extends Command {
	private readonly _undoEditing: UndoEditing;

	constructor(undoEditing: UndoEditing) {
		super();
		this._undoEditing = undoEditing;
	}

	override execute(): void {
		this._undoEditing.undo();
		this.fire('revert');
	}

	protected _checkEnabled(): boolean {
		return this._undoEditing.canUndo();
	}
}
