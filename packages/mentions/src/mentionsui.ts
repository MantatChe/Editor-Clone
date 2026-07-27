// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	createFeedQueryFunction,
	DEFAULT_MENTION_ERROR_TEXT,
	DEFAULT_MENTION_LOADING_TEXT,
	DEFAULT_MENTION_MARKER,
	DEFAULT_MINIMUM_CHARACTERS,
	type MentionFeedConfig,
} from './mentionfeed.js';
import MentionsEditing from './mentionsediting.js';

/**
 * Listens for the `@` trigger in the editor, shows an autocomplete panel
 * positioned below the cursor, filters feed items, and executes
 * `insertMention` on selection.
 *
 * Keyboard navigation: Arrow Up/Down to highlight, Enter to select,
 * Escape to close.
 */
export default class MentionsUI extends Plugin {
	static override readonly pluginName = 'MentionsUI';
	static override readonly requires = [MentionsEditing] as const;

	private _panelElement: HTMLDivElement | null = null;
	private _listElement: HTMLUListElement | null = null;
	private _isOpen = false;
	private _triggerPosition: model.Position | null = null;
	private _queryText = '';
	private _items: readonly string[] = [];
	private _highlightedIndex = 0;
	private _feedConfigs: Array<{
		marker: string;
		query: (q: string) => Promise<readonly string[]>;
		minimumCharacters: number;
		loadingText: string;
		errorText: string;
	}> = [];
	private _activeFeedIndex = -1;
	private _requestId = 0;
	private _boundOnDocumentClick: ((e: MouseEvent) => void) | null = null;
	private _boundOnKeyDown: ((e: KeyboardEvent) => void) | null = null;

	override init(): void {
		const editor = this.editor;

		// Read config.
		const mentionConfig = editor.config.get('mention') as
			| { feeds?: readonly MentionFeedConfig[] }
			| undefined;
		const feedConfigs = mentionConfig?.feeds ?? [
			{ marker: DEFAULT_MENTION_MARKER, feed: [], minimumCharacters: DEFAULT_MINIMUM_CHARACTERS },
		];

		this._feedConfigs = feedConfigs.map(cfg => ({
			marker: cfg.marker ?? DEFAULT_MENTION_MARKER,
			query: createFeedQueryFunction(cfg.feed),
			minimumCharacters: cfg.minimumCharacters ?? DEFAULT_MINIMUM_CHARACTERS,
			loadingText: normalizeStatusText(cfg.loadingText, DEFAULT_MENTION_LOADING_TEXT),
			errorText: normalizeStatusText(cfg.errorText, DEFAULT_MENTION_ERROR_TEXT),
		}));

		// Build panel DOM.
		this._panelElement = document.createElement('div');
		this._panelElement.classList.add('editor-mention-panel');
		this._panelElement.setAttribute('role', 'region');
		this._panelElement.setAttribute('aria-label', 'Mention autocomplete');
		this._panelElement.setAttribute('aria-busy', 'false');
		this._panelElement.style.cssText =
			'position:absolute;display:none;z-index:9999;background:#fff;' +
			'border:1px solid #ccc;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.15);' +
			'max-height:200px;overflow-y:auto;min-width:150px;';

		this._listElement = document.createElement('ul');
		this._listElement.setAttribute('role', 'listbox');
		this._listElement.setAttribute('aria-label', 'Mention suggestions');
		this._listElement.setAttribute('aria-busy', 'false');
		this._listElement.style.cssText = 'list-style:none;margin:0;padding:4px 0;';
		this._panelElement.appendChild(this._listElement);

		document.body.appendChild(this._panelElement);

		// Listen to model changes to detect trigger characters.
		this.editor.model.on(
			'change:data',
			() => this._onModelChange(),
		);

		// Close on outside click.
		this._boundOnDocumentClick = (e: MouseEvent) => {
			if (this._isOpen && this._panelElement && !this._panelElement.contains(e.target as Node)) {
				this._closePanel();
			}
		};
		document.addEventListener('mousedown', this._boundOnDocumentClick, true);

		// Keyboard navigation.
		this._boundOnKeyDown = (e: KeyboardEvent) => this._onKeyDown(e);
		document.addEventListener('keydown', this._boundOnKeyDown, true);
	}

	override destroy(): void | Promise<void> {
		this._closePanel();
		if (this._panelElement?.parentNode) {
			this._panelElement.parentNode.removeChild(this._panelElement);
		}
		if (this._boundOnDocumentClick) {
			document.removeEventListener('mousedown', this._boundOnDocumentClick, true);
		}
		if (this._boundOnKeyDown) {
			document.removeEventListener('keydown', this._boundOnKeyDown, true);
		}
		return super.destroy();
	}

	private _onModelChange(): void {
		const editor = this.editor;
		const selection = editor.model.selection;
		if (!selection.isCollapsed) {
			this._closePanel();
			return;
		}

		const position = selection.getFirstPosition();
		if (!position) {
			this._closePanel();
			return;
		}

		// Walk backward from caret to find a trigger marker.
		const textBefore = this._getTextBeforeCaret(position);
		if (!textBefore) {
			this._closePanel();
			return;
		}

		// Find the last trigger marker in the text.
		let bestMatch: { feedIndex: number; marker: string; query: string; markerOffset: number } | null = null;
		for (let i = 0; i < this._feedConfigs.length; i++) {
			const cfg = this._feedConfigs[i]!;
			const lastIdx = textBefore.lastIndexOf(cfg.marker);
			if (lastIdx === -1) continue;

			const query = textBefore.slice(lastIdx + cfg.marker.length);
			// Verify no spaces in query (mention queries are continuous).
			if (query.includes(' ')) continue;

			if (!bestMatch || lastIdx > bestMatch.markerOffset) {
				bestMatch = { feedIndex: i, marker: cfg.marker, query, markerOffset: lastIdx };
			}
		}

		if (!bestMatch) {
			this._closePanel();
			return;
		}

		const cfg = this._feedConfigs[bestMatch.feedIndex]!;
		if (bestMatch.query.length < cfg.minimumCharacters) {
			// Show empty panel or keep open with previous items if marker was just typed.
			if (bestMatch.query.length === 0 && !this._isOpen) {
				this._closePanel();
				return;
			}
			if (!this._isOpen) {
				this._closePanel();
				return;
			}
		}

		this._activeFeedIndex = bestMatch.feedIndex;
		this._queryText = bestMatch.query;

		// Store the position of the marker for range replacement.
		const markerPos = model.Position.fromParentAndOffset(
			position.parent as model.Element,
			position.offset - bestMatch.query.length - bestMatch.marker.length,
		);
		this._triggerPosition = markerPos;

		// Query the feed. The request token prevents slower stale requests from
		// replacing the current query's loading state or results.
		const requestId = ++this._requestId;
		this._items = [];
		this._highlightedIndex = 0;
		this._showLoading(cfg.loadingText);
		void cfg
			.query(bestMatch.query)
			.then(results => {
				if (requestId !== this._requestId) return;
				this._items = results;
				this._highlightedIndex = 0;
				if (results.length > 0) {
					this._setBusy(false);
					this._openPanel();
					this._renderItems();
				} else {
					this._closePanel();
				}
			})
			.catch(() => {
				if (requestId !== this._requestId) return;
				this._showError(cfg.errorText);
			});
	}

	private _getTextBeforeCaret(position: model.Position): string | null {
		const parent = position.parent;
		if (!(parent instanceof model.Element)) return null;

		let text = '';
		for (const child of parent.getChildren()) {
			if (child instanceof model.Text) {
				const startOffset = child.startOffset ?? 0;
				const endOffset = startOffset + child.offsetSize;
				if (endOffset <= position.offset) {
					text += child.data;
				} else if (startOffset < position.offset) {
					text += child.data.slice(0, position.offset - startOffset);
				}
			}
		}
		return text;
	}

	private _openPanel(): void {
		if (!this._panelElement) return;
		this._isOpen = true;
		this._panelElement.style.display = 'block';
		this._positionPanel();
	}

	private _closePanel(): void {
		if (!this._panelElement) return;
		this._requestId++;
		this._isOpen = false;
		this._panelElement.style.display = 'none';
		this._setBusy(false);
		this._items = [];
		this._activeFeedIndex = -1;
		this._queryText = '';
		this._triggerPosition = null;
	}

	private _positionPanel(): void {
		if (!this._panelElement) return;

		// Try to position below the native caret.
		const domSelection = window.getSelection();
		if (!domSelection || domSelection.rangeCount === 0) return;

		const domRange = domSelection.getRangeAt(0);
		const rect = domRange.getBoundingClientRect();

		this._panelElement.style.top = `${rect.bottom + window.scrollY + 4}px`;
		this._panelElement.style.left = `${rect.left + window.scrollX}px`;
	}

	private _renderItems(): void {
		if (!this._listElement) return;
		this._setBusy(false);
		this._listElement.innerHTML = '';

		for (let i = 0; i < this._items.length; i++) {
			const item = this._items[i]!;
			const li = document.createElement('li');
			li.setAttribute('role', 'option');
			li.setAttribute('aria-selected', String(i === this._highlightedIndex));
			li.textContent = item;
			li.style.cssText =
				'padding:6px 12px;cursor:pointer;font-size:14px;';
			if (i === this._highlightedIndex) {
				li.style.backgroundColor = '#e8f0fe';
			}
			li.addEventListener('mousedown', (e) => {
				e.preventDefault();
				e.stopPropagation();
				this._selectItem(i);
			});
			li.addEventListener('mouseenter', () => {
				this._highlightedIndex = i;
				this._renderItems();
			});
			this._listElement.appendChild(li);
		}
	}

	private _selectItem(index: number): void {
		const item = this._items[index];
		if (!item) return;

		const editor = this.editor;
		const triggerPos = this._triggerPosition;
		const currentPos = editor.model.selection.getFirstPosition();
		if (!triggerPos || !currentPos) return;

		const cfg = this._feedConfigs[this._activeFeedIndex];
		const marker = cfg?.marker ?? DEFAULT_MENTION_MARKER;

		// Build the range from marker start to current caret.
		const range = new model.Range(triggerPos, currentPos);
		const mentionText = `${marker}${item}`;

		this._closePanel();

		editor.execute('insertMention', {
			mention: mentionText,
			range,
		});
	}

	private _onKeyDown(e: KeyboardEvent): void {
		if (!this._isOpen) return;

		switch (e.key) {
			case 'ArrowDown':
				if (this._items.length === 0) return;
				e.preventDefault();
				e.stopPropagation();
				this._highlightedIndex = Math.min(this._highlightedIndex + 1, this._items.length - 1);
				this._renderItems();
				break;
			case 'ArrowUp':
				if (this._items.length === 0) return;
				e.preventDefault();
				e.stopPropagation();
				this._highlightedIndex = Math.max(this._highlightedIndex - 1, 0);
				this._renderItems();
				break;
			case 'Enter':
				if (this._items.length === 0) return;
				e.preventDefault();
				e.stopPropagation();
				this._selectItem(this._highlightedIndex);
				break;
			case 'Escape':
				e.preventDefault();
				e.stopPropagation();
				this._closePanel();
				break;
		}
	}

	private _showLoading(message: string): void {
		this._setBusy(true);
		this._openPanel();
		this._renderState('loading', message);
	}

	private _showError(message: string): void {
		this._items = [];
		this._highlightedIndex = 0;
		this._setBusy(false);
		this._openPanel();
		this._renderState('error', message);
	}

	private _setBusy(isBusy: boolean): void {
		const value = String(isBusy);
		this._panelElement?.setAttribute('aria-busy', value);
		this._listElement?.setAttribute('aria-busy', value);
	}

	private _renderState(state: 'loading' | 'error', message: string): void {
		const list = this._listElement;
		if (!list) return;
		list.replaceChildren();

		const item = document.createElement('li');
		item.setAttribute('data-editor-mention-state', state);
		item.setAttribute('role', state === 'loading' ? 'status' : 'alert');
		item.setAttribute('aria-live', state === 'loading' ? 'polite' : 'assertive');
		item.style.cssText =
			'display:flex;align-items:center;gap:8px;padding:8px 12px;color:#555;font-size:14px;';

		if (state === 'loading') {
			const spinner = document.createElement('span');
			spinner.setAttribute('aria-hidden', 'true');
			spinner.setAttribute('data-editor-mention-spinner', '');
			spinner.style.cssText =
				'display:inline-block;width:12px;height:12px;border:2px solid #ccd5e0;' +
				'border-top-color:#3367d6;border-radius:50%;animation:editor-mention-spin .8s linear infinite;';
			item.append(spinner);
		}

		const label = document.createElement('span');
		label.textContent = message;
		item.append(label);
		list.append(item);
	}
}

function normalizeStatusText(value: string | undefined, fallback: string): string {
	const normalized = value?.trim();
	return normalized || fallback;
}
