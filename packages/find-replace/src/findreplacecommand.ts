// SPDX-License-Identifier: MIT

/**
 * Commands for find-and-replace.
 *
 * Three commands are defined:
 *
 * - `findReplace` — execute a search (or cycle through results).
 * - `replace`     — replace the active match.
 * - `replaceAll`  — replace every match.
 *
 * Each command delegates to {@link FindReplaceEditing} methods so all
 * mutation logic lives in one place.
 */

import { Command } from '@editor-clone/core';
import type FindReplaceEditing from './findreplaceediting.js';
import type { SearchOptions } from './findreplacestate.js';

// ---------------------------------------------------------------------------
// FindCommand
// ---------------------------------------------------------------------------

/** Payload accepted by the `findReplace` command. */
export interface FindCommandPayload extends SearchOptions {
	/** If set, cycle to the next/previous match instead of re-searching. */
	readonly direction?: 'next' | 'previous';
}

/**
 * Execute a search, or cycle through existing results.
 *
 * When `direction` is absent the full search is re-run. When `direction`
 * is `'next'` or `'previous'` the active index is cycled without
 * re-scanning the document.
 */
export class FindCommand extends Command {
	override get affectsData(): boolean {
		return false;
	}

	override execute(payload: FindCommandPayload = { searchText: '' }): void {
		const editor = this.editor;
		if (!editor) return;

		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing | undefined;
		if (!editing) return;

		if (payload.direction) {
			editing.cycleMatch(payload.direction);
			this.refresh();
			return;
		}

		editing.find(payload);
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (isSourceEditingModeActive(editor)) return false;
		const root = editor.model.getRoot('main');
		return root !== null && root !== undefined;
	}

	protected _getValue(): FindCommandValue {
		const editor = this.editor;
		if (!editor) return emptyValue();

		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing | undefined;
		if (!editing) return emptyValue();

		return {
			searchText: editing.state.searchText,
			matchCase: editing.state.matchCase,
			wholeWord: editing.state.wholeWord,
			useRegex: editing.state.useRegex,
			matchCount: editing.state.matchCount,
			activeIndex: editing.state.activeIndex,
		};
	}
}

function isSourceEditingModeActive(editor: NonNullable<FindCommand['editor']>): boolean {
	const sourceEditingCommand = editor.commands.get('sourceEditing');
	return sourceEditingCommand?.value === true;
}

/** The value shape exposed by FindCommand. */
export interface FindCommandValue {
	readonly searchText: string;
	readonly matchCase: boolean;
	readonly wholeWord: boolean;
	readonly useRegex: boolean;
	readonly matchCount: number;
	readonly activeIndex: number;
}

function emptyValue(): FindCommandValue {
	return {
		searchText: '',
		matchCase: false,
		wholeWord: false,
		useRegex: false,
		matchCount: 0,
		activeIndex: -1,
	};
}

// ---------------------------------------------------------------------------
// ReplaceCommand
// ---------------------------------------------------------------------------

/** Payload accepted by the `replace` command. */
export interface ReplaceCommandPayload {
	/** The string to insert in place of the active match. */
	readonly replacement: string;
}

/**
 * Replace the currently active match (if any) and re-search.
 */
export class ReplaceCommand extends Command {
	override execute(payload: ReplaceCommandPayload = { replacement: '' }): void {
		const editor = this.editor;
		if (!editor) return;

		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing | undefined;
		if (!editing) return;

		editing.replaceCurrent(payload.replacement ?? '');
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (isSourceEditingModeActive(editor)) return false;

		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing | undefined;
		if (!editing) return false;

		return editing.hasActiveMatch();
	}
}

// ---------------------------------------------------------------------------
// ReplaceAllCommand
// ---------------------------------------------------------------------------

/** Payload accepted by the `replaceAll` command. */
export interface ReplaceAllCommandPayload extends SearchOptions {
	/** The string to insert in place of every match. */
	readonly replacement: string;
}

/**
 * Replace every occurrence in the document matching the search options.
 */
export class ReplaceAllCommand extends Command {
	override execute(payload: ReplaceAllCommandPayload = { searchText: '', replacement: '' }): void {
		const editor = this.editor;
		if (!editor) return;

		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing | undefined;
		if (!editing) return;

		const options: SearchOptions = {
			searchText: payload.searchText || editing.getLastOptions().searchText,
			matchCase: payload.matchCase ?? editing.getLastOptions().matchCase,
			wholeWord: payload.wholeWord ?? editing.getLastOptions().wholeWord,
			useRegex: payload.useRegex ?? editing.getLastOptions().useRegex,
		};

		editing.replaceAll(options, payload.replacement ?? '');
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (isSourceEditingModeActive(editor)) return false;

		return Boolean(editor.model.getRoot('main'));
	}
}
