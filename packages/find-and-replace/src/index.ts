// SPDX-License-Identifier: MIT

export { default as FindAndReplace } from './findandreplace.js';
export { default as FindAndReplaceEditing } from './findandreplaceediting.js';
export { default as FindAndReplaceUI } from './findandreplaceui.js';
export { default as FindCommand } from './findcommand.js';
export { default as ReplaceCommand } from './replacecommand.js';
export { default as ReplaceAllCommand } from './replaceallcommand.js';
export { findTextMatches, buildSearchPattern } from './findutils.js';
export { findResultMarkerName, isFindResultMarker, FIND_RESULT_PREFIX } from './constants.js';

export type { FindCommandValue, FindCommandPayload } from './findcommand.js';
export type { ReplaceCommandPayload } from './replacecommand.js';
export type { ReplaceAllCommandPayload } from './replaceallcommand.js';
export type { FindOptions, FindMatch } from './findutils.js';
