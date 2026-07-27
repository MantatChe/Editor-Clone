// SPDX-License-Identifier: MIT

// Plugin
export { default as FindReplace } from './findreplace.js';
export { default as FindReplaceEditing } from './findreplaceediting.js';

// Commands
export {
	FindCommand,
	ReplaceCommand,
	ReplaceAllCommand,
} from './findreplacecommand.js';

// State
export { default as FindReplaceState } from './findreplacestate.js';

// Utilities
export { buildSearchRegExp, searchInRoot, markerNameForIndex, isFindResultMarker } from './findreplaceediting.js';

// Types
export type { SearchMatch, SearchOptions } from './findreplacestate.js';
export type { FindCommandPayload, FindCommandValue, ReplaceCommandPayload, ReplaceAllCommandPayload } from './findreplacecommand.js';
