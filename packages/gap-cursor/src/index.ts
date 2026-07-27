// SPDX-License-Identifier: MIT

export { default as GapCursor } from './gapcursor.js';
export { default as GapCursorEditing } from './gapcursorediting.js';
export {
	GAP_CURSOR_AFTER_ATTRIBUTE,
	GAP_CURSOR_BEFORE_ATTRIBUTE,
	GAP_CURSOR_EDITING_PLUGIN,
	GAP_CURSOR_PLUGIN,
	GAP_CURSOR_ROOT_ATTRIBUTE,
	GAP_CURSOR_STYLE_ID,
} from './constants.js';
export {
	findGapCursorContext,
	isBlockObject,
	isGapCursorPosition,
	type GapCursorContext,
	type GapCursorSide,
} from './modelutils.js';
export { installGapCursorStyles } from './styles.js';
