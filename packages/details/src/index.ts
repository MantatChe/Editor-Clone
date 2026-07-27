// SPDX-License-Identifier: MIT

export { default as Details } from './details.js';
export { default as DetailsEditing } from './detailsediting.js';
export { default as DetailsUI } from './detailsui.js';
export {
	InsertDetailsCommand,
	ToggleDetailsCollapseCommand,
	findEnclosingDetails,
	fixDetailsStructure,
} from './detailscommands.js';
export type { InsertDetailsCommandExecuteOptions } from './detailscommands.js';
export type { DetailsConfig } from './detailsconfig.js';
export { readDetailsConfig } from './detailsconfig.js';
export { installDetailsStyles } from './detailsstyles.js';
export {
	DETAILS_CLASS,
	DETAILS_COLLAPSED_ATTRIBUTE,
	DETAILS_COLLAPSED_MARKER_ATTRIBUTE,
	DETAILS_CONTENT_CLASS,
	DETAILS_CONTENT_MARKER_ATTRIBUTE,
	DETAILS_CONTENT_MODEL,
	DETAILS_MARKER_ATTRIBUTE,
	DETAILS_MODEL,
	DETAILS_STYLE_ID,
	DETAILS_SUMMARY_CLASS,
	DETAILS_SUMMARY_MODEL,
	INSERT_DETAILS_COMMAND,
	TOGGLE_DETAILS_COLLAPSE_COMMAND,
} from './constants.js';
