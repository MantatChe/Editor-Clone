// SPDX-License-Identifier: MIT
// Tracks per-step checkpoints aligned with editor undo — one push per document mutation.

import { documentMatches, type ActionSnapshot } from './action-oracles.js';

export interface UndoRedoStacks {
	readonly undo: ActionSnapshot[];
	readonly redo: ActionSnapshot[];
}

export function createUndoRedoStacks(): UndoRedoStacks {
	return { undo: [], redo: [] };
}

/** Match runner pool filter — do not undo/redo without tracked checkpoints. */
export function actionAllowedByStacks(actionName: string, stacks: UndoRedoStacks): boolean {
	if (actionName === 'undo' && stacks.undo.length === 0) return false;
	if (actionName === 'redo' && stacks.redo.length === 0) return false;
	return true;
}

/** Document content changed (not caret-only moves). */
export function documentChanged(before: ActionSnapshot, after: ActionSnapshot): boolean {
	return before.data !== after.data || before.plainText !== after.plainText;
}

/** Any observable editor state change including selection. */
export function observableStateChanged(before: ActionSnapshot, after: ActionSnapshot): boolean {
	return (
		documentChanged(before, after) ||
		before.selection !== after.selection ||
		before.selectionOffset !== after.selectionOffset ||
		before.selectionBlockIndex !== after.selectionBlockIndex
	);
}

export function pushUndoCheckpoint(stacks: UndoRedoStacks, checkpoint: ActionSnapshot): void {
	stacks.undo.push(checkpoint);
	stacks.redo.length = 0;
}

export function peekUndoCheckpoint(stacks: UndoRedoStacks): ActionSnapshot | undefined {
	return stacks.undo[stacks.undo.length - 1];
}

export function popUndoCheckpoint(stacks: UndoRedoStacks): ActionSnapshot | undefined {
	return stacks.undo.pop();
}

export function pushRedoCheckpoint(stacks: UndoRedoStacks, checkpoint: ActionSnapshot): void {
	stacks.redo.push(checkpoint);
}

export function peekRedoCheckpoint(stacks: UndoRedoStacks): ActionSnapshot | undefined {
	return stacks.redo[stacks.redo.length - 1];
}

export function popRedoCheckpoint(stacks: UndoRedoStacks): ActionSnapshot | undefined {
	return stacks.redo.pop();
}

/**
 * Find the checkpoint matching post-undo document state and drop newer entries
 * (editor may batch multiple mutations into one undo step).
 */
export function alignUndoStackToDocument(stacks: UndoRedoStacks, after: ActionSnapshot): ActionSnapshot | undefined {
	for (let index = stacks.undo.length - 1; index >= 0; index--) {
		const checkpoint = stacks.undo[index]!;
		if (documentMatches(checkpoint, after)) {
			stacks.undo.length = index;
			return checkpoint;
		}
	}
	return undefined;
}

export function alignRedoStackToDocument(stacks: UndoRedoStacks, after: ActionSnapshot): ActionSnapshot | undefined {
	for (let index = stacks.redo.length - 1; index >= 0; index--) {
		const checkpoint = stacks.redo[index]!;
		if (documentMatches(checkpoint, after)) {
			stacks.redo.length = index;
			return checkpoint;
		}
	}
	return undefined;
}
