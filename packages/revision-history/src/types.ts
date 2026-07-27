// SPDX-License-Identifier: MIT

export interface RevisionAuthor {
	readonly id: string;
	readonly name: string;
	readonly color?: string;
}

export interface Revision {
	readonly id: string;
	readonly name: string;
	readonly data: string;
	readonly author: RevisionAuthor;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly automatic: boolean;
	readonly reason?: string;
}

export interface RevisionInput {
	readonly id?: string;
	readonly name?: string;
	readonly data: string;
	readonly author?: Partial<RevisionAuthor>;
	readonly createdAt?: string;
	readonly updatedAt?: string;
	readonly automatic?: boolean;
	readonly reason?: string;
}

export type RevisionDiffOperationType = 'equal' | 'insert' | 'delete';

export interface RevisionDiffOperation {
	readonly type: RevisionDiffOperationType;
	readonly text: string;
}

export interface RevisionDiffStats {
	readonly addedCharacters: number;
	readonly deletedCharacters: number;
	readonly unchangedCharacters: number;
}

export interface RevisionDiffResult {
	readonly from: Revision;
	readonly to: Revision;
	readonly operations: readonly RevisionDiffOperation[];
	readonly stats: RevisionDiffStats;
}

export interface RevisionSaveOptions {
	readonly id?: string;
	readonly name?: string;
	readonly data?: string;
	readonly author?: Partial<RevisionAuthor>;
	readonly createdAt?: string;
	readonly automatic?: boolean;
	readonly reason?: string;
}

export interface RevisionRestoreOptions {
	readonly revisionId: string;
	readonly saveCurrentRevision?: boolean;
	readonly currentRevisionName?: string;
}

export interface RevisionCompareOptions {
	readonly fromRevisionId: string;
	readonly toRevisionId: string;
}

export interface RevisionHistoryAutoSaveConfig {
	readonly enabled?: boolean;
	readonly changesThreshold?: number;
	readonly intervalMs?: number;
	readonly namePrefix?: string;
}

export interface RevisionHistoryConfig {
	readonly container?: HTMLElement | null;
	readonly currentUser?: Partial<RevisionAuthor>;
	readonly initialRevisions?: readonly RevisionInput[];
	readonly autoSave?: RevisionHistoryAutoSaveConfig;
	readonly onChange?: (revisions: readonly Revision[]) => void;
}
