// SPDX-License-Identifier: MIT

import { Command, type Editor } from '@editor-clone/core';
import type { model } from '@editor-clone/engine';
import {
	findAdjacentRootBlock,
	findRootBlockMoveTargetIndex,
	getSelectedRootBlocks,
	moveRootBlocksToIndex,
	removeRootBlocks,
	resolveBlockTarget,
	selectRootBlock,
	serializeRootBlocks,
	type BlockMoveDirection,
	type BlockSelectionDirection,
	type SerializedSelectedBlocks,
} from './blockutils.js';

export class SelectBlockCommand extends Command {
	override execute(target?: unknown): void {
		const editor = this.editor;
		if (!editor) return;
		const block = resolveBlockTarget(editor, target);
		if (!block) return;
		clearNativeSelectionIntent(editor);
		editor.model.change(writer => selectRootBlock(writer, block));
		clearNativeSelectionIntent(editor);
		refreshCommands(editor);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		return Boolean(editor?.model.getRoot('main')?.childCount);
	}
}

export class SelectAdjacentBlockCommand extends Command {
	constructor(private readonly _direction: BlockSelectionDirection) {
		super();
	}

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		const block = findAdjacentRootBlock(editor.model.selection, editor.model.schema, this._direction);
		if (!block) return;
		clearNativeSelectionIntent(editor);
		editor.model.change(writer => selectRootBlock(writer, block));
		clearNativeSelectionIntent(editor);
		refreshCommands(editor);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return findAdjacentRootBlock(editor.model.selection, editor.model.schema, this._direction) !== null;
	}
}

export class DeleteSelectedBlocksCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		const blocks = getSelectedRootBlocks(editor.model.selection, editor.model.schema);
		if (blocks.length === 0) return;
		editor.model.change(writer => removeRootBlocks(writer, blocks));
		refreshCommands(editor);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedRootBlocks(editor.model.selection, editor.model.schema).length > 0;
	}
}

export class CopySelectedBlocksCommand extends Command {
	override execute(): SerializedSelectedBlocks | null {
		const editor = this.editor;
		if (!editor) return null;
		const blocks = getSelectedRootBlocks(editor.model.selection, editor.model.schema);
		return serializeRootBlocks(editor, blocks);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedRootBlocks(editor.model.selection, editor.model.schema).length > 0;
	}
}

export class CutSelectedBlocksCommand extends Command {
	override execute(): SerializedSelectedBlocks | null {
		const editor = this.editor;
		if (!editor) return null;
		const blocks = getSelectedRootBlocks(editor.model.selection, editor.model.schema);
		const data = serializeRootBlocks(editor, blocks);
		if (!data) return null;
		editor.model.change(writer => removeRootBlocks(writer, blocks));
		refreshCommands(editor);
		return data;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedRootBlocks(editor.model.selection, editor.model.schema).length > 0;
	}
}

export class MoveSelectedBlocksCommand extends Command {
	constructor(private readonly _direction: BlockMoveDirection) {
		super();
	}

	override execute(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const blocks = getSelectedRootBlocks(editor.model.selection, editor.model.schema);
		const targetIndex = findRootBlockMoveTargetIndex(editor.model.schema, blocks, this._direction);
		if (targetIndex === null) return false;
		let moved = false;
		clearNativeSelectionIntent(editor);
		editor.model.change(writer => {
			moved = moveRootBlocksToIndex(writer, blocks, targetIndex);
		});
		clearNativeSelectionIntent(editor);
		refreshCommands(editor);
		return moved;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const blocks = getSelectedRootBlocks(editor.model.selection, editor.model.schema);
		return findRootBlockMoveTargetIndex(editor.model.schema, blocks, this._direction) !== null;
	}
}

export class MoveSelectedBlocksToCommand extends Command {
	override execute(options?: { readonly index?: number }): boolean {
		const editor = this.editor;
		if (!editor || !Number.isInteger(options?.index)) return false;
		const blocks = getSelectedRootBlocks(editor.model.selection, editor.model.schema);
		if (blocks.length === 0) return false;
		let moved = false;
		clearNativeSelectionIntent(editor);
		editor.model.change(writer => {
			moved = moveRootBlocksToIndex(writer, blocks, options!.index!);
		});
		clearNativeSelectionIntent(editor);
		refreshCommands(editor);
		return moved;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedRootBlocks(editor.model.selection, editor.model.schema).length > 0;
	}
}

export function selectedBlocks(editor: {
	model: { selection: model.Selection; schema: model.Schema };
}): model.Element[] {
	return getSelectedRootBlocks(editor.model.selection, editor.model.schema);
}

function refreshCommands(editor: Editor): void {
	for (const [, command] of editor.commands) command.refresh();
}

function clearNativeSelectionIntent(editor: Editor): void {
	(
		editor.editing.view as unknown as {
			_setUserInitiatedSelection?: (value: boolean) => void;
		}
	)._setUserInitiatedSelection?.(false);
}
