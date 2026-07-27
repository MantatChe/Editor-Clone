// SPDX-License-Identifier: MIT

/**
 * Observable search state shared between the editing plugin and commands.
 *
 * Designed as a plain data container that the editing plugin mutates and
 * commands read. Extends Observable so UI layers can bind to property changes
 * (e.g. `matchCount`, `activeIndex`, `searchText`).
 */

import { Observable } from '@editor-clone/utils';
import type { model } from '@editor-clone/engine';

/** A single text match described by its model range. */
export interface SearchMatch {
	/** The model range covering the matched text. */
	readonly range: model.Range;
}

/** Options controlling how the search pattern is constructed. */
export interface SearchOptions {
	/** The search term (literal string or regex source when `useRegex` is true). */
	readonly searchText: string;
	/** When true, comparison is case-sensitive. Default false. */
	readonly matchCase?: boolean;
	/** When true, only whole-word hits are returned. Default false. */
	readonly wholeWord?: boolean;
	/** When true, `searchText` is treated as a JavaScript regex. Default false. */
	readonly useRegex?: boolean;
}

/**
 * Centralised, observable state for the find-replace feature.
 *
 * Property changes fire through the inherited `Observable.set()` mechanism,
 * so views and commands can `bind(...).to(state, ...)` reactively.
 */
export default class FindReplaceState extends Observable {
	constructor() {
		super();
		this.set('searchText', '');
		this.set('replaceText', '');
		this.set('matchCase', false);
		this.set('wholeWord', false);
		this.set('useRegex', false);
		this.set('matchCount', 0);
		this.set('activeIndex', -1);
	}

	// ---------------------------------------------------------------
	// Typed accessors — thin wrappers over `Observable.get/set`
	// ---------------------------------------------------------------

	get searchText(): string {
		return (this.get('searchText') as string) ?? '';
	}
	set searchText(value: string) {
		this.set('searchText', value);
	}

	get replaceText(): string {
		return (this.get('replaceText') as string) ?? '';
	}
	set replaceText(value: string) {
		this.set('replaceText', value);
	}

	get matchCase(): boolean {
		return (this.get('matchCase') as boolean) ?? false;
	}
	set matchCase(value: boolean) {
		this.set('matchCase', value);
	}

	get wholeWord(): boolean {
		return (this.get('wholeWord') as boolean) ?? false;
	}
	set wholeWord(value: boolean) {
		this.set('wholeWord', value);
	}

	get useRegex(): boolean {
		return (this.get('useRegex') as boolean) ?? false;
	}
	set useRegex(value: boolean) {
		this.set('useRegex', value);
	}

	get matchCount(): number {
		return (this.get('matchCount') as number) ?? 0;
	}
	set matchCount(value: number) {
		this.set('matchCount', value);
	}

	get activeIndex(): number {
		return (this.get('activeIndex') as number) ?? -1;
	}
	set activeIndex(value: number) {
		this.set('activeIndex', value);
	}

	/** Reset all state back to defaults. */
	clear(): void {
		this.searchText = '';
		this.replaceText = '';
		this.matchCase = false;
		this.wholeWord = false;
		this.useRegex = false;
		this.matchCount = 0;
		this.activeIndex = -1;
	}

	/** Snapshot the current search options (for command payloads). */
	toSearchOptions(): SearchOptions {
		return {
			searchText: this.searchText,
			matchCase: this.matchCase,
			wholeWord: this.wholeWord,
			useRegex: this.useRegex,
		};
	}
}
