// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import CompareRevisionsCommand from './commands/comparerevisionscommand.js';
import RestoreRevisionCommand from './commands/restorerevisioncommand.js';
import SaveRevisionCommand from './commands/saverevisioncommand.js';
import { RevisionHistoryRepository } from './revisionhistoryrepository.js';
import type {
	Revision,
	RevisionCompareOptions,
	RevisionDiffResult,
	RevisionHistoryAutoSaveConfig,
	RevisionHistoryConfig,
	RevisionRestoreOptions,
	RevisionSaveOptions,
} from './types.js';

/** Registers revision history commands, repository state, automatic snapshots, and restore flow. */
export default class RevisionHistoryEditing extends Plugin {
	static override readonly pluginName = 'RevisionHistoryEditing';
	static override readonly requires = [ParagraphEditing];

	readonly repository: RevisionHistoryRepository;
	private readonly _currentUser: RevisionHistoryConfig['currentUser'];
	private _autoSave: RevisionHistoryAutoSaveConfig = {};
	private _autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
	private _changesSinceRevision = 0;
	private _automaticRevisionCount = 0;
	private _readyForAutoSave = false;
	private _isRestoring = false;
	private _onChange: ((revisions: readonly Revision[]) => void) | null = null;

	constructor(editor: Editor) {
		super(editor);
		const config = readRevisionHistoryConfig(editor.config.get('revisionHistory'));
		this._currentUser = config.currentUser;
		this.repository = new RevisionHistoryRepository({ currentUser: this._currentUser });
	}

	override init(): void {
		this.editor.config.define({
			revisionHistory: {
				container: null,
				currentUser: undefined,
				initialRevisions: [],
				autoSave: {
					enabled: false,
					changesThreshold: 5,
					intervalMs: 0,
					namePrefix: 'Automatic revision',
				},
				onChange: undefined,
			} satisfies RevisionHistoryConfig,
		});

		this.editor.addCommand('saveRevision', new SaveRevisionCommand(options => this._saveRevision(options)));
		this.editor.addCommand(
			'restoreRevision',
			new RestoreRevisionCommand(options => this._restoreRevision(options)),
		);
		this.editor.addCommand(
			'compareRevisions',
			new CompareRevisionsCommand(options => this._compareRevisions(options)),
		);

		this.listenTo(this.editor.model, 'change:data', () => this._handleDocumentChange());
	}

	override afterInit(): void {
		const config = readRevisionHistoryConfig(this.editor.config.get('revisionHistory'));
		this._autoSave = normalizeAutoSaveConfig(config.autoSave);
		this._onChange = config.onChange ?? null;
		this.repository.importRevisions(config.initialRevisions ?? []);
		this._automaticRevisionCount = this.repository.revisions.filter(revision => revision.automatic).length;
		if (this._onChange) {
			this.listenTo(this.repository, 'change:revisions', (_info, revisions) =>
				this._onChange?.(revisions as readonly Revision[]),
			);
		}
		this._readyForAutoSave = true;
	}

	override destroy(): void {
		this._clearAutoSaveTimer();
		this._onChange = null;
		super.destroy();
	}

	private _saveRevision(options: RevisionSaveOptions = {}): Revision {
		const revision = this.repository.addRevision({
			id: options.id,
			name: options.name,
			data: options.data ?? this.editor.getData(),
			author: options.author ?? this._currentUser,
			createdAt: options.createdAt,
			automatic: options.automatic,
			reason: options.reason,
		});
		this._changesSinceRevision = 0;
		if (revision.automatic) this._automaticRevisionCount++;
		return revision;
	}

	private _restoreRevision(options: RevisionRestoreOptions): Revision | null {
		const revision = this.repository.getRevision(options.revisionId);
		if (!revision) return null;
		if (options.saveCurrentRevision) {
			this._saveRevision({
				name: options.currentRevisionName ?? 'Before restore',
				reason: `before restoring ${revision.id}`,
			});
		}
		this._isRestoring = true;
		try {
			this.editor.setData(revision.data);
			this._changesSinceRevision = 0;
			this._clearAutoSaveTimer();
			this.repository.clearDiff();
		} finally {
			this._isRestoring = false;
		}
		return revision;
	}

	private _compareRevisions(options: RevisionCompareOptions): RevisionDiffResult | null {
		return this.repository.compare(options.fromRevisionId, options.toRevisionId);
	}

	private _handleDocumentChange(): void {
		if (!this._readyForAutoSave || this._isRestoring || this._autoSave.enabled !== true) return;
		this._changesSinceRevision++;
		const threshold = Math.max(1, Math.floor(this._autoSave.changesThreshold ?? 5));
		if (this._changesSinceRevision >= threshold) {
			this._clearAutoSaveTimer();
			this._saveAutomaticRevision('change threshold');
			return;
		}
		const intervalMs = Math.max(0, Math.floor(this._autoSave.intervalMs ?? 0));
		if (intervalMs > 0) {
			this._clearAutoSaveTimer();
			this._autoSaveTimer = setTimeout(() => this._saveAutomaticRevision('interval'), intervalMs);
		}
	}

	private _saveAutomaticRevision(reason: string): Revision | null {
		this._clearAutoSaveTimer();
		const data = this.editor.getData();
		const latest = this.repository.latestRevision;
		if (latest?.data === data) {
			this._changesSinceRevision = 0;
			return null;
		}
		const prefix = this._autoSave.namePrefix?.trim() || 'Automatic revision';
		return this._saveRevision({
			name: `${prefix} ${this._automaticRevisionCount + 1}`,
			data,
			automatic: true,
			reason,
		});
	}

	private _clearAutoSaveTimer(): void {
		if (!this._autoSaveTimer) return;
		clearTimeout(this._autoSaveTimer);
		this._autoSaveTimer = null;
	}
}

function readRevisionHistoryConfig(raw: unknown): RevisionHistoryConfig {
	return raw && typeof raw === 'object' ? (raw as RevisionHistoryConfig) : {};
}

function normalizeAutoSaveConfig(raw: unknown): RevisionHistoryAutoSaveConfig {
	const value = raw && typeof raw === 'object' ? (raw as RevisionHistoryAutoSaveConfig) : {};
	return {
		enabled: value.enabled === true,
		changesThreshold: value.changesThreshold,
		intervalMs: value.intervalMs,
		namePrefix: value.namePrefix,
	};
}
