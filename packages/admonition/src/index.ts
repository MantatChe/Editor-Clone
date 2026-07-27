// SPDX-License-Identifier: MIT

export { default as Admonition } from './admonition.js';
export { default as AdmonitionEditing } from './admonitionediting.js';
export { default as AdmonitionUI } from './admonitionui.js';
export {
	InsertAdmonitionCommand,
	SetAdmonitionTypeCommand,
	findEnclosingAdmonition,
	fixAdmonitionStructure,
} from './admonitioncommands.js';
export type {
	InsertAdmonitionCommandExecuteOptions,
	SetAdmonitionTypeCommandExecuteOptions,
} from './admonitioncommands.js';
export type {
	AdmonitionConfig,
	AdmonitionDefinition,
	NormalizedAdmonitionConfig,
	NormalizedAdmonitionDefinition,
} from './admonitionconfig.js';
export {
	DEFAULT_ADMONITION_DEFINITIONS,
	definitionForType,
	normalizeType,
	readAdmonitionConfig,
} from './admonitionconfig.js';
export {
	getAdmonitionContent,
	getAdmonitionTitle,
	getAdmonitionType,
	iconForAdmonition,
	registerAdmonitionConversion,
} from './admonitionconversion.js';
export { installAdmonitionStyles } from './admonitionstyles.js';
export {
	ADMONITION_CLASS,
	ADMONITION_CONTENT_EDITING_CLASS,
	ADMONITION_CONTENT_MARKER_ATTRIBUTE,
	ADMONITION_CONTENT_MODEL,
	ADMONITION_CONTENT_VIEW,
	ADMONITION_DATA_ICON_ATTRIBUTE,
	ADMONITION_DATA_TYPE_ATTRIBUTE,
	ADMONITION_EDITING_CLASS,
	ADMONITION_EDITING_TYPE_ATTRIBUTE,
	ADMONITION_ICON_ATTRIBUTE,
	ADMONITION_MARKER_ATTRIBUTE,
	ADMONITION_MODEL,
	ADMONITION_STYLE_ID,
	ADMONITION_TITLE_CLASS,
	ADMONITION_TITLE_EDITING_CLASS,
	ADMONITION_TITLE_ICON_ATTRIBUTE,
	ADMONITION_TITLE_MARKER_ATTRIBUTE,
	ADMONITION_TITLE_MODEL,
	ADMONITION_TITLE_VIEW,
	ADMONITION_TYPE_ATTRIBUTE,
	ADMONITION_VIEW,
	INSERT_ADMONITION_COMMAND,
	SET_ADMONITION_TYPE_COMMAND,
} from './constants.js';
