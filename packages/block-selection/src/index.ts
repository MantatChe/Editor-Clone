// SPDX-License-Identifier: MIT

export { default as BlockSelection } from './blockselection.js';
export {
	default as BlockSelectionEditing,
	readBlockSelectionConfig,
	type BlockSelectionConfig,
} from './blockselectionediting.js';
export {
	SelectBlockCommand,
	SelectAdjacentBlockCommand,
	DeleteSelectedBlocksCommand,
	CopySelectedBlocksCommand,
	CutSelectedBlocksCommand,
	MoveSelectedBlocksCommand,
	MoveSelectedBlocksToCommand,
	selectedBlocks,
} from './blockselectioncommands.js';
export {
	isSelectableRootBlock,
	getSelectedRootBlocks,
	findCurrentRootBlock,
	findAdjacentRootBlock,
	findRootBlockMoveTargetIndex,
	selectRootBlock,
	selectRootBlocks,
	removeRootBlocks,
	moveRootBlocksToIndex,
	serializeRootBlocks,
	type BlockMoveDirection,
	type BlockSelectionDirection,
	type SerializedSelectedBlocks,
} from './blockutils.js';
export {
	BLOCK_SELECTION_PLUGIN,
	BLOCK_SELECTION_EDITING_PLUGIN,
	BLOCK_SELECTION_SELECTED_ATTRIBUTE,
	BLOCK_SELECTION_CLASS,
	BLOCK_SELECTION_SELECTED_CLASS,
	SELECT_BLOCK_COMMAND,
	SELECT_PREVIOUS_BLOCK_COMMAND,
	SELECT_NEXT_BLOCK_COMMAND,
	DELETE_SELECTED_BLOCKS_COMMAND,
	COPY_SELECTED_BLOCKS_COMMAND,
	CUT_SELECTED_BLOCKS_COMMAND,
	MOVE_SELECTED_BLOCKS_UP_COMMAND,
	MOVE_SELECTED_BLOCKS_DOWN_COMMAND,
	MOVE_SELECTED_BLOCKS_TO_COMMAND,
} from './constants.js';
