// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import type { Locale } from '@editor-clone/utils';
import { getEditorUI } from '@editor-clone/paragraph';
import { WORD_COUNT_COMPONENT } from './constants.js';
import WordCountView from './wordcountview.js';
import { countEditorWordsAndCharacters, type WordCountStats } from './wordcountutils.js';

export type WordCountDefaultDisplay = 'all' | 'words' | 'characters' | 'paragraphs';

export interface WordCountConfig {
	/** Optional DOM mount point for the live word-count status view. */
	readonly container?: HTMLElement | null;
	/** Show the word count in rendered views. Defaults to true. */
	readonly displayWords?: boolean;
	/** Show the character count in rendered views. Defaults to true. */
	readonly displayCharacters?: boolean;
	/** Show the paragraph count in rendered views. Defaults to true. */
	readonly displayParagraphs?: boolean;
	/**
	 * Selects the initial status metric when individual display flags are not
	 * provided. Defaults to `all`.
	 */
	readonly defaultDisplay?: WordCountDefaultDisplay;
	/** Add this many characters for each Enter-created block boundary. Defaults to 0. */
	readonly countEnterAs?: number;
	/** Called whenever the observable stats refresh, including the initial document snapshot. */
	readonly onUpdate?: (stats: WordCountStats) => void;
}

interface NormalizedWordCountConfig {
	readonly container: HTMLElement | null;
	readonly displayWords: boolean;
	readonly displayCharacters: boolean;
	readonly displayParagraphs: boolean;
	readonly onUpdate: ((stats: WordCountStats) => void) | null;
}

/** Observable word/character counting plugin with an optional renderable status view. */
export default class WordCount extends Plugin {
	static override readonly pluginName = 'WordCount';

	private readonly _views = new Set<WordCountView>();
	private _containerView: WordCountView | null = null;
	private _onUpdate: ((stats: WordCountStats) => void) | null = null;
	private _refreshScheduled = false;

	override init(): void {
		this.editor.config.define({
			wordCount: {
				container: null,
				displayWords: undefined,
				displayCharacters: undefined,
				displayParagraphs: undefined,
				defaultDisplay: 'all',
				countEnterAs: 0,
				onUpdate: undefined,
			} satisfies WordCountConfig,
		});
		this.set({ words: 0, characters: 0, paragraphs: 0 });

		this.listenTo(this.editor.model, 'change:data', () => {
			if (this._isLargeDocument()) {
				this._scheduleRefresh();
				return;
			}
			this._refresh();
		});
		this._registerUIComponent();
	}

	override afterInit(): void {
		const config = readWordCountConfig(this.editor.config.get('wordCount'));
		this._onUpdate = config.onUpdate;
		this._refresh(true);

		if (config.container) {
			config.container.appendChild(this.wordCountContainer);
		}
	}

	get words(): number {
		return Number(this.get('words') ?? 0);
	}

	get characters(): number {
		return Number(this.get('characters') ?? 0);
	}

	get paragraphs(): number {
		return Number(this.get('paragraphs') ?? 0);
	}

	/** Primary status element for code that wants to mount the counter outside a toolbar. */
	get wordCountContainer(): HTMLElement {
		const view = this._ensureContainerView();
		if (!view.isRendered) view.render();
		return view.element!;
	}

	override destroy(): void {
		for (const view of [...this._views]) view.destroy();
		this._views.clear();
		this._containerView = null;
		this._onUpdate = null;
		this._refreshScheduled = false;
		super.destroy();
	}

	private _registerUIComponent(): void {
		const ui = getEditorUI(this.editor);
		if (!ui) return;

		ui.componentFactory.add(WORD_COUNT_COMPONENT, locale => this._createBoundView(locale));
	}

	private _refresh(force = false): void {
		this._refreshScheduled = false;
		const next = countEditorWordsAndCharacters(this.editor);
		const changed =
			next.words !== this.words ||
			next.characters !== this.characters ||
			next.paragraphs !== this.paragraphs;
		this.set(next as unknown as Record<string, unknown>);

		for (const view of this._views) view.setStats(next);
		if (force || changed) this._onUpdate?.({ ...next });
	}

	private _scheduleRefresh(): void {
		if (this._refreshScheduled) return;
		this._refreshScheduled = true;
		const run = () => {
			if (!this._refreshScheduled) return;
			this._refresh();
		};
		const requestIdle = (globalThis as typeof globalThis & {
			requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
		}).requestIdleCallback;
		if (typeof requestIdle === 'function') {
			requestIdle(run, { timeout: 250 });
			return;
		}
		setTimeout(run, 16);
	}

	private _isLargeDocument(): boolean {
		const root = this.editor.model.getRoot('main');
		return Boolean(root && root.childCount > 100);
	}

	private _ensureContainerView(): WordCountView {
		if (!this._containerView || this._containerView.isDestroyed) {
			this._containerView = this._createBoundView(this.editor.locale);
		}
		return this._containerView;
	}

	private _createBoundView(locale: Locale | undefined): WordCountView {
		const config = readWordCountConfig(this.editor.config.get('wordCount'));
		const view = new WordCountView(locale, {
			displayWords: config.displayWords,
			displayCharacters: config.displayCharacters,
			displayParagraphs: config.displayParagraphs,
		});
		view.bind('words').to(this, 'words');
		view.bind('characters').to(this, 'characters');
		view.bind('paragraphs').to(this, 'paragraphs');
		view.setStats({ words: this.words, characters: this.characters, paragraphs: this.paragraphs });
		this._views.add(view);
		return view;
	}
}

function readWordCountConfig(raw: unknown): NormalizedWordCountConfig {
	const value = isRecord(raw) ? raw : {};
	const defaultDisplay = normalizeDefaultDisplay(value.defaultDisplay);
	return {
		container: isHTMLElementLike(value.container) ? value.container : null,
		displayWords:
			typeof value.displayWords === 'boolean'
				? value.displayWords
				: defaultDisplay === 'all' || defaultDisplay === 'words',
		displayCharacters:
			typeof value.displayCharacters === 'boolean'
				? value.displayCharacters
				: defaultDisplay === 'all' || defaultDisplay === 'characters',
		displayParagraphs:
			typeof value.displayParagraphs === 'boolean'
				? value.displayParagraphs
				: defaultDisplay === 'all' || defaultDisplay === 'paragraphs',
		onUpdate: typeof value.onUpdate === 'function' ? (value.onUpdate as (stats: WordCountStats) => void) : null,
	};
}

function normalizeDefaultDisplay(value: unknown): WordCountDefaultDisplay {
	return value === 'words' || value === 'characters' || value === 'paragraphs' ? value : 'all';
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object';
}

function isHTMLElementLike(value: unknown): value is HTMLElement {
	return (
		typeof value === 'object' &&
		value !== null &&
		'appendChild' in value &&
		'tagName' in value &&
		'nodeType' in value
	);
}
