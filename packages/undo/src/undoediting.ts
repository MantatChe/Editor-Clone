// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import UndoCommand from './undocommand.js';
import RedoCommand from './redocommand.js';

type SerializedOperation = model.operation.SerializedOperation;

interface UndoBatch {
	readonly fromVersion: number;
	readonly toVersion: number;
	readonly undoGroup?: string | null;
	/** Inverse ops in reverse application order, serialized at push time. */
	readonly inverseSerialized: SerializedOperation[];
	/** Forward ops for redo, serialized at push time. */
	readonly forwardSerialized: SerializedOperation[];
	/** Selection snapshot before the forward batch. Restored after undo. */
	readonly selectionBefore?: model.SerializedSelection;
	/** Selection snapshot after the forward batch. Restored after redo. */
	readonly selectionAfter?: model.SerializedSelection;
}

/**
 * Maintains undo/redo stacks and registers undo/redo commands.
 *
 * One `Document.change()` batch equals one undo step. Inverse ops are captured
 * at push time (Option C) so undo does not re-query `model.History` after
 * version drift from prior undo steps. Undone batches are still flagged in
 * History for OT branch tracking.
 *
 * @see Sun et al., CSCW 1998 — Operational Transformation in Real-Time Group Editors
 */
export default class UndoEditing extends Plugin {
	static override readonly pluginName = 'UndoEditing';

	private readonly _undoStack: UndoBatch[] = [];
	private readonly _redoStack: UndoBatch[] = [];
	private _isUndoRedo = false;
	private _maxStackDepth: number = 100;
	private _maxBatchSize: number = 50;

	override init(): void {
		const editor = this.editor;

		const undoConfig = editor.config.get('undo') as { maxStackDepth?: number; maxBatchSize?: number } | undefined;
		this._maxStackDepth = undoConfig?.maxStackDepth ?? 100;
		this._maxBatchSize = undoConfig?.maxBatchSize ?? 50;

		this.listenTo(editor.model, 'change:data', (_evt, ...args) => {
			const payload = args[0] as model.ChangeDataPayload;
			if (this._isUndoRedo) return;
			if (payload?.isUndoable === false) {
				// Non-undoable operations (e.g. setData) replace the document,
				// making previous undo/redo history invalid. Clear both stacks.
				this._undoStack.length = 0;
				this._redoStack.length = 0;
				this._refreshUndoRedoCommands();
				return;
			}
			if (!payload || payload.operations.length === 0) return;
			if (payload.operations.every(isUiOnlyMarkerOperation)) {
				this._refreshUndoRedoCommands();
				return;
			}
			if (payload.isDocumentReset) {
				// Whole-document replacements invalidate older undo/redo history,
				// but public editor.setData() should still create one reversible
				// replacement step for the content that was visible just before
				// the call.
				this._undoStack.length = 0;
				this._redoStack.length = 0;
			}

			const ops = payload.operations;
			let inverseSerialized: SerializedOperation[];
			try {
				inverseSerialized = [...ops].reverse().map(op => op.getReversed().toJSON());
			} catch {
				// Non-undoable batches (e.g. setData via DocumentFragment) are skipped.
				return;
			}

			const toVersion = editor.model.version;
			const fromVersion = toVersion - ops.length + 1;
			const forwardSerialized = ops.map(op => op.toJSON());
			const batch: UndoBatch = {
				fromVersion,
				toVersion,
				undoGroup: payload.undoGroup,
				inverseSerialized,
				forwardSerialized,
				selectionBefore: payload.selectionBefore,
				selectionAfter: payload.selectionAfter,
			};
			this._pushUndoBatch(batch);
			this._redoStack.length = 0;
			this._refreshUndoRedoCommands();
		});

		const undoCommand = new UndoCommand(this);
		const redoCommand = new RedoCommand(this);
		editor.addCommand('undo', undoCommand);
		editor.addCommand('redo', redoCommand);

		editor.keystrokes.set('Ctrl+Z', { commandName: 'undo' });
		editor.keystrokes.set('Ctrl+Y', { commandName: 'redo' });
		editor.keystrokes.set('Ctrl+Shift+Z', { commandName: 'redo' });
	}

	canUndo(): boolean {
		return this._undoStack.length > 0;
	}

	canRedo(): boolean {
		return this._redoStack.length > 0;
	}

	undo(): void {
		const batch = this._undoStack.pop();
		if (!batch || batch.inverseSerialized.length === 0) return;

		this._isUndoRedo = true;
		const applied: model.operation.Operation[] = [];
		try {
			this.editor.model.change(
				writer => {
					for (const serialized of batch.inverseSerialized) {
						const op = model.operation.OperationFactory.fromJSON(serialized, this.editor.model);
						writer.applyOperation(op);
						applied.push(op);
					}
					this._restoreSelection(writer, batch.selectionBefore);
				},
				{ isUndoable: false, isUndoRedo: true },
			);
			this.editor.model.history.markOperationsAsUndone(batch.fromVersion, batch.toVersion);
			this._redoStack.push({
				...batch,
				forwardSerialized: reverseAppliedOperations(applied),
			});
			this.editor.editing.forceRender();
			this._refreshUndoRedoCommands();
		} finally {
			this._isUndoRedo = false;
		}
	}

	redo(): void {
		const batch = this._redoStack.pop();
		if (!batch || batch.forwardSerialized.length === 0) return;

		this._isUndoRedo = true;
		const applied: model.operation.Operation[] = [];
		try {
			this.editor.model.change(
				writer => {
					for (const serialized of batch.forwardSerialized) {
						const op = model.operation.OperationFactory.fromJSON(serialized, this.editor.model);
						writer.applyOperation(op);
						applied.push(op);
					}
					this._restoreSelection(writer, batch.selectionAfter);
				},
				{ isUndoable: false, isUndoRedo: true },
			);
			this._undoStack.push({
				...batch,
				inverseSerialized: reverseAppliedOperations(applied),
			});
			this.editor.editing.forceRender();
			this._refreshUndoRedoCommands();
		} finally {
			this._isUndoRedo = false;
		}
	}

	private _pushUndoBatch(batch: UndoBatch): void {
		const previous = this._undoStack[this._undoStack.length - 1];
		if (previous && previous.undoGroup && previous.undoGroup === batch.undoGroup) {
			// Auto-split: if merging would exceed maxBatchSize, push as separate batch.
			const mergedSize = previous.forwardSerialized.length + batch.forwardSerialized.length;
			if (mergedSize > this._maxBatchSize) {
				this._undoStack.push(batch);
				this._enforceStackDepth();
				this._refreshUndoRedoCommands();
				return;
			}
			this._undoStack[this._undoStack.length - 1] = {
				fromVersion: previous.fromVersion,
				toVersion: batch.toVersion,
				undoGroup: previous.undoGroup,
				inverseSerialized: [...batch.inverseSerialized, ...previous.inverseSerialized],
				forwardSerialized: [...previous.forwardSerialized, ...batch.forwardSerialized],
				selectionBefore: previous.selectionBefore,
				selectionAfter: batch.selectionAfter,
			};
			this._refreshUndoRedoCommands();
			return;
		}
		this._undoStack.push(batch);
		this._enforceStackDepth();
		this._refreshUndoRedoCommands();
	}

	private _enforceStackDepth(): void {
		while (this._undoStack.length > this._maxStackDepth) {
			this._undoStack.shift();
		}
		while (this._redoStack.length > this._maxStackDepth) {
			this._redoStack.shift();
		}
	}

	private _refreshUndoRedoCommands(): void {
		this.editor.commands.get('undo')?.refresh();
		this.editor.commands.get('redo')?.refresh();
	}

	private _restoreSelection(writer: model.Writer, snapshot: model.SerializedSelection | undefined): void {
		if (!snapshot) return;

		let ranges: model.Range[];
		try {
			ranges = snapshot.ranges.map(range => model.operation.deserializeRange(this.editor.model, range));
		} catch {
			// The batch content has already been reverted/redone. If a stale
			// snapshot cannot be mapped after an unusual external mutation, keep
			// the undo/redo operation successful rather than crashing the editor.
			return;
		}
		if (ranges.length === 0) {
			writer.setSelection(null);
		} else if (ranges.length === 1) {
			writer.setSelection(ranges[0]!, { backward: snapshot.isBackward });
		} else {
			writer.setSelection(ranges, { backward: snapshot.isBackward });
		}

		for (const [key] of [...this.editor.model.selection.getAttributes()]) {
			writer.removeSelectionAttribute(key);
		}
		for (const [key, value] of snapshot.attributes) {
			writer.setSelectionAttribute(key, value);
		}
	}
}

function isUiOnlyMarkerOperation(op: model.operation.Operation): boolean {
	return op instanceof model.operation.MarkerOperation && op.affectsData === false;
}

function reverseAppliedOperations(operations: readonly model.operation.Operation[]): SerializedOperation[] {
	return [...operations].reverse().map(op => op.getReversed().toJSON());
}
