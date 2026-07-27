// SPDX-License-Identifier: MIT

/**
 * Editing-side logic for find-and-replace:
 *
 * 1. Walk text nodes in the model to build a flat character index.
 * 2. Run the search pattern against that index.
 * 3. Map regex match offsets back to model Ranges.
 * 4. Materialise each match as a `findResult:N` marker so the editing
 *    downcast pipeline can highlight them in the view.
 * 5. Provide replace (single & all) by removing the matched range and
 *    inserting the replacement string.
 *
 * The marker prefix `findResult:` is an editing-only artefact — it does NOT
 * survive in the data output and does NOT produce undo steps (affectsData=false).
 */

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import FindReplaceState, { type SearchMatch, type SearchOptions } from './findreplacestate.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Marker name prefix for find results. */
const MARKER_PREFIX = 'findResult';

/** Build a marker name for the match at `index`. */
export function markerNameForIndex(index: number): string {
	return `${MARKER_PREFIX}:${index}`;
}

/** Test whether a marker name belongs to this feature. */
export function isFindResultMarker(name: string): boolean {
	return name.startsWith(`${MARKER_PREFIX}:`);
}

// ---------------------------------------------------------------------------
// Text-index helpers
// ---------------------------------------------------------------------------

/**
 * A position in the flat character index. Maps each character back to
 * the model Position pair that brackets it.
 */
interface CharEntry {
	readonly start: model.Position;
	readonly end: model.Position;
}

/** Flat character index built from a model subtree. */
interface TextIndex {
	/** One entry per character. */
	readonly chars: readonly CharEntry[];
	/** Concatenated plain text of all text nodes. */
	readonly text: string;
}

/**
 * Walk all text nodes inside `root` using the Range walker in
 * single-character mode, producing a flat character index.
 */
function buildTextIndex(root: model.Element): TextIndex {
	const chars: CharEntry[] = [];
	let text = '';

	for (const step of model.Range.createIn(root).getWalker({ singleCharacters: true })) {
		if (step.type !== 'text') continue;
		chars.push({ start: step.previousPosition, end: step.nextPosition });
		text += step.item.data;
	}

	return { chars, text };
}

/**
 * Build a model Range spanning from `chars[startOffset]` to
 * `chars[startOffset + length - 1]`.
 */
function rangeFromCharSpan(
	chars: readonly CharEntry[],
	startOffset: number,
	length: number,
): model.Range | null {
	if (length <= 0 || startOffset < 0 || startOffset + length > chars.length) return null;
	const first = chars[startOffset];
	const last = chars[startOffset + length - 1];
	if (!first || !last) return null;
	return new model.Range(first.start, last.end);
}

// ---------------------------------------------------------------------------
// Pattern construction
// ---------------------------------------------------------------------------

/** Escape special regex metacharacters in a literal string. */
function escapeForRegex(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a global RegExp from user options. Returns `null` if the query is
 * empty or the regex source is invalid.
 */
export function buildSearchRegExp(options: SearchOptions): RegExp | null {
	const { searchText, matchCase, wholeWord, useRegex } = options;
	if (!searchText) return null;

	const flags = `g${matchCase ? '' : 'i'}`;

	if (useRegex) {
		try {
			return new RegExp(searchText, flags);
		} catch {
			return null;
		}
	}

	let source = escapeForRegex(searchText);
	if (wholeWord) {
		source = `${needsLeadingWordBoundary(searchText) ? '\\b' : ''}${source}${needsTrailingWordBoundary(searchText) ? '\\b' : ''}`;
	}
	return new RegExp(source, flags);
}

function needsLeadingWordBoundary(searchText: string): boolean {
	const first = searchText[0];
	return first !== undefined && /\w/.test(first);
}

function needsTrailingWordBoundary(searchText: string): boolean {
	const last = searchText.at(-1);
	return last !== undefined && /\w/.test(last);
}

// ---------------------------------------------------------------------------
// Core search
// ---------------------------------------------------------------------------

/**
 * Search all text nodes inside `root` and return matches.
 */
export function searchInRoot(root: model.Element, options: SearchOptions): SearchMatch[] {
	const pattern = buildSearchRegExp(options);
	if (!pattern) return [];

	const { chars, text } = buildTextIndex(root);
	if (!text) return [];

	const results: SearchMatch[] = [];
	for (const m of text.matchAll(pattern)) {
		const idx = m.index;
		if (idx === undefined || idx < 0) continue;
		const range = rangeFromCharSpan(chars, idx, m[0].length);
		if (range) results.push({ range });
	}
	return results;
}

// ---------------------------------------------------------------------------
// FindReplaceEditing plugin
// ---------------------------------------------------------------------------

/**
 * Registers search state, manages find-result markers, and performs text
 * replacement in the model.
 *
 * This plugin is the engine of the feature; the commands (`FindCommand`,
 * `ReplaceCommand`, `ReplaceAllCommand`) delegate to its methods.
 *
 * No UI is included — that is the responsibility of a separate UI plugin.
 */
export default class FindReplaceEditing extends Plugin {
	static override readonly pluginName = 'FindReplaceEditing';
	static override readonly requires = [] as const;

	/** Shared observable state. */
	readonly state = new FindReplaceState();

	/** The current list of matches (rebuilt on every `find()`). */
	private _matches: SearchMatch[] = [];

	/** Stashed options from the last `find()` call so `replace` can re-search. */
	private _lastOptions: SearchOptions = { searchText: '' };

	// ---------------------------------------------------------------
	// Plugin lifecycle
	// ---------------------------------------------------------------

	override init(): void {
		// Nothing to register at init — commands register themselves.
	}

	override destroy(): void | Promise<void> {
		this.state.stopListening();
		return super.destroy();
	}

	// ---------------------------------------------------------------
	// Public API called by commands
	// ---------------------------------------------------------------

	/**
	 * Execute a search: scan text, create markers, update state.
	 */
	find(options: SearchOptions): void {
		const editor = this.editor;
		const root = editor.model.getRoot('main');
		if (!root) return;

		this._lastOptions = { ...options };
		const matches = searchInRoot(root, options);
		this._matches = matches;

		const activeIndex = matches.length > 0 ? 0 : -1;

		editor.model.change(writer => {
			this._clearMarkers(writer);

			for (let i = 0; i < matches.length; i++) {
				const match = matches[i];
				if (!match) continue;
				writer.addMarker(markerNameForIndex(i), {
					range: match.range,
					usingOperation: false,
					affectsData: false,
				});
			}

			if (activeIndex >= 0) {
				const activeMatch = matches[activeIndex];
				if (activeMatch) {
					writer.setSelection(activeMatch.range);
				}
			}
		});

		this.state.searchText = options.searchText;
		this.state.matchCase = options.matchCase ?? false;
		this.state.wholeWord = options.wholeWord ?? false;
		this.state.useRegex = options.useRegex ?? false;
		this.state.matchCount = matches.length;
		this.state.activeIndex = activeIndex;
	}

	/**
	 * Cycle to the next or previous match.
	 */
	cycleMatch(direction: 'next' | 'previous'): void {
		if (this._matches.length === 0) return;

		let index = this.state.activeIndex;
		if (direction === 'next') {
			index = (index + 1) % this._matches.length;
		} else {
			index = (index - 1 + this._matches.length) % this._matches.length;
		}

		this.state.activeIndex = index;

		const match = this._matches[index];
		if (match) {
			this.editor.model.change(writer => {
				writer.setSelection(match.range);
			});
		}
	}

	/**
	 * Replace the currently active match with `replacement`, then re-search.
	 */
	replaceCurrent(replacement: string): void {
		const match = this._matches[this.state.activeIndex];
		if (!match) return;

		this.editor.model.change(writer => {
			writer.remove(match.range);
			writer.insertText(replacement, match.range.start);
		});

		// Re-search so indices and markers stay consistent.
		this.find(this._lastOptions);
	}

	/**
	 * Replace every match. Re-searches to confirm 0 remaining.
	 */
	replaceAll(options: SearchOptions, replacement: string): void {
		const root = this.editor.model.getRoot('main');
		if (!root) return;

		const matches = searchInRoot(root, options);
		if (matches.length === 0) {
			this.find(options);
			return;
		}

		this.editor.model.change(writer => {
			this._clearMarkers(writer);
			// Replace back-to-front so earlier positions remain valid.
			for (let i = matches.length - 1; i >= 0; i--) {
				const m = matches[i];
				if (!m) continue;
				writer.remove(m.range);
				writer.insertText(replacement, m.range.start);
			}
		});

		this.find(options);
	}

	/**
	 * Clear all find markers and reset state. Called when the user closes
	 * the search UI or the plugin is destroyed.
	 */
	clearSearch(): void {
		this.editor.model.change(writer => {
			this._clearMarkers(writer);
		});
		this._matches = [];
		this.state.matchCount = 0;
		this.state.activeIndex = -1;
	}

	/** Whether there is an active match that can be replaced. */
	hasActiveMatch(): boolean {
		const idx = this.state.activeIndex;
		return idx >= 0 && idx < this._matches.length;
	}

	/** Last search options (for re-search after replace). */
	getLastOptions(): SearchOptions {
		return { ...this._lastOptions };
	}

	// ---------------------------------------------------------------
	// Private
	// ---------------------------------------------------------------

	/** Remove all `findResult:*` markers from the model. */
	private _clearMarkers(writer: model.Writer): void {
		for (const marker of [...this.editor.model.markers.getAll()]) {
			if (isFindResultMarker(marker.name)) {
				writer.removeMarker(marker.name);
			}
		}
	}
}
