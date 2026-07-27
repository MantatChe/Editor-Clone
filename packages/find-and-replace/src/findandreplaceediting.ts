// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { findResultMarkerName, isFindResultMarker } from './constants.js';
import FindCommand, { type FindCommandValue } from './findcommand.js';
import ReplaceCommand, { type ReplaceCommandPayload } from './replacecommand.js';
import ReplaceAllCommand, { type ReplaceAllCommandPayload } from './replaceallcommand.js';
import {
	buildSearchPattern,
	findTextMatches,
	hasPreservedHtmlTextMatches,
	replacePreservedHtmlText,
	replaceRangeText,
	type FindMatch,
	type FindOptions,
} from './findutils.js';

const FIND_RESULT_CLASS = 'ck-find-result';
const FIND_RESULT_PRIORITY = 5;

/** Registers find/replace commands, search state, and editing-only marker downcast. */
export default class FindAndReplaceEditing extends Plugin {
	static override readonly pluginName = 'FindAndReplaceEditing';
	static override readonly requires = [ParagraphEditing];

	private readonly _registeredMarkers = new Set<string>();
	private readonly _markerElements = new Map<string, view.AttributeElement>();
	private _matches: FindMatch[] = [];
	private _activeIndex = -1;
	private _lastOptions: FindOptions = { query: '' };
	private _refreshAfterDocumentChangeQueued = false;
	private _refreshingAfterDocumentChange = false;
	private _updatingFindMarkers = false;
	private _autoRefreshSuspension = 0;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			findAndReplace: {
				enabled: true,
			},
		});

		editor.addCommand('find', new FindCommand());
		editor.addCommand('replace', new ReplaceCommand());
		editor.addCommand('replaceAll', new ReplaceAllCommand());

		this.listenTo(editor.model, 'change:data', () => {
			this._scheduleRefreshAfterDocumentChange();
		});
	}

	find(options: FindOptions): FindCommandValue {
		const editor = this.editor;
		const root = editor.model.getRoot('main');
		if (!root) return this.getState();

		this._lastOptions = {
			query: options.query ?? '',
			matchCase: Boolean(options.matchCase),
			wholeWord: Boolean(options.wholeWord),
			useRegex: Boolean(options.useRegex),
		};

		const matches = findTextMatches(root, this._lastOptions);
		this._matches = matches;
		this._activeIndex = matches.length > 0 ? 0 : -1;

		this._updatingFindMarkers = true;
		try {
			editor.model.change(writer => {
				this._clearFindMarkers(writer);
				for (let index = 0; index < matches.length; index++) {
					const name = findResultMarkerName(index);
					this._ensureMarkerDowncast(name);
					writer.addMarker(name, {
						range: matches[index]!.range,
						usingOperation: true,
						affectsData: false,
					});
				}
				this._selectActiveMatch(writer);
			});
		} finally {
			this._updatingFindMarkers = false;
		}

		editor.editing.forceRender();
		editor.commands.get('find')?.refresh();
		editor.commands.get('replace')?.refresh();
		editor.commands.get('replaceAll')?.refresh();
		return this.getState();
	}

	cycleActiveMatch(direction: 'next' | 'previous'): FindCommandValue {
		if (this._matches.length === 0) return this.getState();

		if (direction === 'next') {
			this._activeIndex = (this._activeIndex + 1) % this._matches.length;
		} else {
			this._activeIndex = (this._activeIndex - 1 + this._matches.length) % this._matches.length;
		}

		this.editor.model.change(writer => this._selectActiveMatch(writer));
		this.editor.commands.get('find')?.refresh();
		this.editor.commands.get('replace')?.refresh();
		return this.getState();
	}

	replaceActive(payload: ReplaceCommandPayload): void {
		const replacement = payload.replacement ?? '';
		const options: FindOptions = {
			query: payload.query ?? this._lastOptions.query,
			matchCase: payload.matchCase ?? this._lastOptions.matchCase,
			wholeWord: payload.wholeWord ?? this._lastOptions.wholeWord,
			useRegex: payload.useRegex ?? this._lastOptions.useRegex,
		};

		if (!this.hasActiveMatch() && options.query) {
			this.find(options);
		}

		const match = this._matches[this._activeIndex];
		if (!match) return;

		const editor = this.editor;
		const previousActiveIndex = this._activeIndex;
		const replacementMatchCount = countMatchesInReplacement(replacement, options);

		this._withAutoRefreshSuspended(() => {
			editor.model.change(writer => {
				replaceRangeText(writer, match.range, replacement);
			});
		});

		this.find(options);
		this._activateMatchAtIndex(previousActiveIndex + replacementMatchCount);
	}

	replaceAll(payload: ReplaceAllCommandPayload): void {
		const options: FindOptions = {
			query: payload.query ?? this._lastOptions.query,
			matchCase: payload.matchCase ?? this._lastOptions.matchCase,
			wholeWord: payload.wholeWord ?? this._lastOptions.wholeWord,
			useRegex: payload.useRegex ?? this._lastOptions.useRegex,
		};
		const replacement = payload.replacement ?? '';

		const editor = this.editor;
		const root = editor.model.getRoot('main');
		if (!root) return;

		const matches = findTextMatches(root, options);
		const hasPreservedHtmlMatches = hasPreservedHtmlTextMatches(root, options);
		if (matches.length === 0 && !hasPreservedHtmlMatches) {
			this.find(options);
			return;
		}

		this._withAutoRefreshSuspended(() => {
			editor.model.change(writer => {
				this._clearFindMarkers(writer);
				for (let index = matches.length - 1; index >= 0; index--) {
					replaceRangeText(writer, matches[index]!.range, replacement);
				}
				replacePreservedHtmlText(writer, root, options, replacement);
			});
		});

		this.find(options);
	}

	hasActiveMatch(): boolean {
		return this._activeIndex >= 0 && this._activeIndex < this._matches.length;
	}

	canSearch(): boolean {
		const root = this.editor.model.getRoot('main');
		return Boolean(root && !root.isEmpty);
	}

	getState(): FindCommandValue {
		return {
			query: this._lastOptions.query,
			matchCase: Boolean(this._lastOptions.matchCase),
			wholeWord: Boolean(this._lastOptions.wholeWord),
			useRegex: Boolean(this._lastOptions.useRegex),
			matchCount: this._matches.length,
			activeIndex: this._activeIndex,
		};
	}

	private _selectActiveMatch(writer: model.Writer): void {
		const match = this._matches[this._activeIndex];
		if (!match) return;
		writer.setSelection(match.range);
	}

	private _activateMatchAtIndex(index: number): void {
		if (this._matches.length === 0) return;
		this._activeIndex = ((index % this._matches.length) + this._matches.length) % this._matches.length;
		this.editor.model.change(writer => this._selectActiveMatch(writer));
		this.editor.commands.get('find')?.refresh();
		this.editor.commands.get('replace')?.refresh();
	}

	private _clearFindMarkers(writer: model.Writer): void {
		for (const marker of [...this.editor.model.markers.getAll()]) {
			if (isFindResultMarker(marker.name)) writer.removeMarker(marker.name);
		}
	}

	private _ensureMarkerDowncast(markerName: string): void {
		if (this._registeredMarkers.has(markerName)) return;
		this._registeredMarkers.add(markerName);

		const downcast = this.editor.conversion.editingDowncast;
		downcast.onAddMarker(
			markerName,
			(_info, data, api) => {
				if (!data.range) return;
				const viewRange = api.mapper.toViewRange(data.range);
				const markerEl = api.writer.createAttributeElement('mark', FIND_RESULT_PRIORITY, {
					class: FIND_RESULT_CLASS,
					'data-editor-clone-find-result': markerName,
					role: 'mark',
					'aria-label': 'Find result',
				});
				api.writer.wrap(viewRange, markerEl);
				this._markerElements.set(data.markerName ?? markerName, markerEl);
			},
			priorities.normal,
		);

		downcast.onRemoveMarker(
			markerName,
			(_info, data, api) => {
				const key = data.markerName ?? markerName;
				const markerEl = this._markerElements.get(key);
				if (markerEl && data.range) {
					const viewRange = api.mapper.toViewRange(data.range);
					api.writer.unwrap(viewRange, markerEl);
				}
				this._markerElements.delete(key);
			},
			priorities.normal,
		);
	}

	private _scheduleRefreshAfterDocumentChange(): void {
		if (this._updatingFindMarkers || this._refreshingAfterDocumentChange || this._autoRefreshSuspension > 0) return;
		if (!this._lastOptions.query) return;
		if (this._refreshAfterDocumentChangeQueued) return;

		this._refreshAfterDocumentChangeQueued = true;
		queueMicrotask(() => {
			this._refreshAfterDocumentChangeQueued = false;
			if (!this._lastOptions.query) return;

			this._refreshingAfterDocumentChange = true;
			try {
				this.find(this._lastOptions);
			} finally {
				this._refreshingAfterDocumentChange = false;
			}
		});
	}

	private _withAutoRefreshSuspended(callback: () => void): void {
		this._autoRefreshSuspension++;
		try {
			callback();
		} finally {
			this._autoRefreshSuspension--;
		}
	}
}

function countMatchesInReplacement(replacement: string, options: FindOptions): number {
	const pattern = buildSearchPattern(options);
	if (!pattern) return 0;
	let count = 0;
	for (const match of replacement.matchAll(pattern)) {
		if (match[0].length === 0) continue;
		count++;
	}
	return count;
}
