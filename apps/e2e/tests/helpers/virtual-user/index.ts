// SPDX-License-Identifier: MIT

export { DEFAULT_USER_ACTIONS } from './actions.js';
export { MOD_KEY, blurThenRefocusEditor, clickRootBlockCaret, dragSelectAcrossRootBlocks, dragSelectInRootBlock, dragSelectInRootBlockReverse, focusEditor } from './caret.js';
export { assertActionOutcome, assertSnapshotRestored, canStrictCheckSelection, captureActionSnapshot, documentMatches, type ActionMeta, type ActionOracleOptions, type ActionSnapshot } from './action-oracles.js';
export {
	actionAllowedByStacks,
	alignRedoStackToDocument,
	alignUndoStackToDocument,
	createUndoRedoStacks,
	documentChanged,
	pushRedoCheckpoint,
	pushUndoCheckpoint,
	type UndoRedoStacks,
} from './undo-stack.js';
export { VIRTUAL_USER_SHORT_HTML, VIRTUAL_USER_START_HTML, USER_FLOW_START_HTML } from './seed-document.js';
export { executeUserAction, type ExecuteUserActionOptions } from './execute-action.js';
export {
	ACTION_COVERAGE_QUOTAS,
	assertCoverageQuotasMet,
	createCoverageCounter,
	createCoverageReachable,
	formatCoverageSummary,
	pickActionWithCoverage,
	recordCoverageReachable,
	unmetCoverageQuotas,
} from './coverage.js';
export { simulateIMEComposition, simulateIMECompositionCancel, pickRandomIME } from './ime.js';
export { ensureCompositionEnded } from '../classic-editor.js';
export { buildVirtualUserCommandArbitrary, runModelFuzz, type ModelFuzzOptions, type ModelFuzzReal } from './model-fuzz.js';
export { observe, pickCaretAnchor, pickParagraphBlock, pickRandomBlock, pickTextBlock, type CaretAnchor } from './observe.js';
export {
	pickOne,
	randomInt,
	randomPasteHtml,
	randomPastePlain,
	randomText,
	seeded,
	weightedRandom,
	type RandomFn,
} from './random.js';
export { formatTraceForFailure, runVirtualUser, type VirtualUserFailureError, type VirtualUserRunOptions, type VirtualUserRunResult } from './runner.js';
export {
	clearSemanticTrace,
	installSemanticRecorder,
	parseSemanticTrace,
	readSemanticTrace,
	serializeSemanticTrace,
	type SemanticOperation,
	type SemanticTrace,
} from './semantic-trace.js';
export {
	actionTraceToSemanticOperations,
	replaySemanticTrace,
	type ReplayOptions,
	type ReplayResult,
} from './trace-replay.js';
export type { ActionTraceEntry, UserAction, UserBlockSnapshot, UserFocus, UserSelectionKind, UserState } from './types.js';
