// SPDX-License-Identifier: MIT

export { REVISION_HISTORY_COMPONENT, REVISION_ID_PREFIX } from './constants.js';
export { default as RevisionHistory } from './revisionhistory.js';
export { default as RevisionHistoryEditing } from './revisionhistoryediting.js';
export { default as RevisionHistoryUI } from './revisionhistoryui.js';
export { default as RevisionHistoryView } from './revisionhistoryview.js';
export type {
	RevisionHistoryCompareEvent,
	RevisionHistoryRestoreEvent,
	RevisionHistorySaveEvent,
} from './revisionhistoryview.js';
export { RevisionHistoryRepository } from './revisionhistoryrepository.js';
export {
	cloneDiffResult,
	cloneRevision,
	createRevision,
	diffData,
	diffRevisions,
	normalizeRevisionAuthor,
	normalizeRevisionId,
	normalizeRevisionName,
} from './revisionutils.js';
export { default as CompareRevisionsCommand } from './commands/comparerevisionscommand.js';
export { default as RestoreRevisionCommand } from './commands/restorerevisioncommand.js';
export { default as SaveRevisionCommand } from './commands/saverevisioncommand.js';
export type {
	Revision,
	RevisionAuthor,
	RevisionCompareOptions,
	RevisionDiffOperation,
	RevisionDiffOperationType,
	RevisionDiffResult,
	RevisionDiffStats,
	RevisionHistoryAutoSaveConfig,
	RevisionHistoryConfig,
	RevisionInput,
	RevisionRestoreOptions,
	RevisionSaveOptions,
} from './types.js';
