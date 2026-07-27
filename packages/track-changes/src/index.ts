// SPDX-License-Identifier: MIT

export { default as TrackChanges } from './trackchanges.js';
export { default as TrackChangesEditing } from './trackchangesediting.js';
export { default as TrackChangesUI } from './trackchangesui.js';
export { TrackChangesRepository } from './trackchangesrepository.js';
export { default as TrackChangesSidebarView } from './trackchangessidebarview.js';
export { default as TrackChangesDataProcessor } from './trackchangesdataprocessor.js';
export {
	default as ToggleTrackChangesCommand,
	type ToggleTrackChangesCommandOptions,
} from './commands/toggletrackchangescommand.js';
export {
	default as SuggestInsertionCommand,
	type SuggestInsertionCommandOptions,
} from './commands/suggestinsertioncommand.js';
export {
	default as SuggestDeletionCommand,
	type SuggestDeletionCommandOptions,
} from './commands/suggestdeletioncommand.js';
export {
	default as AcceptSuggestionCommand,
	type AcceptSuggestionCommandOptions,
} from './commands/acceptsuggestioncommand.js';
export {
	default as AcceptAllSuggestionsCommand,
	type AcceptAllSuggestionsCommandOptions,
} from './commands/acceptallsuggestionscommand.js';
export {
	default as RejectSuggestionCommand,
	type RejectSuggestionCommandOptions,
} from './commands/rejectsuggestioncommand.js';
export {
	default as RejectAllSuggestionsCommand,
	type RejectAllSuggestionsCommandOptions,
} from './commands/rejectallsuggestionscommand.js';
export {
	default as ResolveSuggestionConflictCommand,
	type ResolveSuggestionConflictCommandOptions,
} from './commands/resolvesuggestionconflictcommand.js';
export {
	SUGGESTION_BOUNDARY_CLASS,
	SUGGESTION_DATA_ATTR,
	SUGGESTION_END_TAG,
	SUGGESTION_ID_ATTR,
	SUGGESTION_MARKER_MODEL,
	SUGGESTION_MARKER_PREFIX,
	SUGGESTION_START_TAG,
	SUGGESTION_TYPE_ATTR,
	TRACK_CHANGES_SIDEBAR_COMPONENT,
} from './constants.js';
export {
	extractSerializedSuggestions,
	extractTextFromRange,
	injectSuggestionMarkerAttributes,
	isSuggestionMarkerName,
	normalizeSuggestionId,
	parseSerializedSuggestion,
	rangeForDeletion,
	rangesOverlap,
	serializeSuggestion,
	stripInternalSuggestionMarkerAttributes,
	suggestionIdFromMarkerName,
	suggestionMarkerName,
} from './suggestionutils.js';
export type {
	SerializedSuggestion,
	Suggestion,
	SuggestionInput,
	SuggestionStatus,
	SuggestionType,
	SuggestionUser,
	TrackChangesConfig,
} from './types.js';
export type {
	TrackChangesAcceptEvent,
	TrackChangesRejectEvent,
	TrackChangesResolveConflictEvent,
} from './trackchangessidebarview.js';
