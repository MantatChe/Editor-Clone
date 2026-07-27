// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import type { WordCountStats } from './wordcountutils.js';

export interface WordCountViewOptions {
	readonly displayWords?: boolean;
	readonly displayCharacters?: boolean;
	readonly displayParagraphs?: boolean;
}

/** Compact live status view for word and character counts. */
export default class WordCountView extends View {
	private readonly _displayWords: boolean;
	private readonly _displayCharacters: boolean;
	private readonly _displayParagraphs: boolean;
	private _wordsElement: HTMLElement | null = null;
	private _charactersElement: HTMLElement | null = null;
	private _paragraphsElement: HTMLElement | null = null;
	private _hostElement: HTMLElement | null = null;

	constructor(locale: Locale | undefined, options: WordCountViewOptions = {}) {
		super();
		this._displayWords = options.displayWords !== false;
		this._displayCharacters = options.displayCharacters !== false;
		this._displayParagraphs = options.displayParagraphs !== false;
		this.set({
			locale,
			words: 0,
			characters: 0,
			paragraphs: 0,
		});
		this.on('change:words', () => this._syncStats());
		this.on('change:characters', () => this._syncStats());
		this.on('change:paragraphs', () => this._syncStats());
	}

	setStats(stats: WordCountStats): void {
		this.set({ words: stats.words, characters: stats.characters, paragraphs: stats.paragraphs });
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		this._hostElement = host;
		host.className = 'ck ck-word-count';
		host.setAttribute('role', 'status');
		host.setAttribute('aria-live', 'polite');
		host.setAttribute('aria-atomic', 'true');
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			gap: '0.5rem',
			minHeight: '2rem',
			boxSizing: 'border-box',
			font: 'inherit',
			fontSize: '13px',
			lineHeight: '1',
			color: '#222',
			whiteSpace: 'nowrap',
		});

		if (this._displayWords) {
			this._wordsElement = document.createElement('span');
			this._wordsElement.className = 'ck ck-word-count__words';
			host.appendChild(this._wordsElement);
		}

		if (this._displayCharacters) {
			this._charactersElement = document.createElement('span');
			this._charactersElement.className = 'ck ck-word-count__characters';
			host.appendChild(this._charactersElement);
		}

		if (this._displayParagraphs) {
			this._paragraphsElement = document.createElement('span');
			this._paragraphsElement.className = 'ck ck-word-count__paragraphs';
			host.appendChild(this._paragraphsElement);
		}

		this._syncStats();
		return host;
	}

	private _syncStats(): void {
		const words = Number(this.get('words') ?? 0);
		const characters = Number(this.get('characters') ?? 0);
		const paragraphs = Number(this.get('paragraphs') ?? 0);
		const wordsLabel = this._label('Words: %0', [words]);
		const charactersLabel = this._label('Characters: %0', [characters]);
		const paragraphsLabel = this._label('Paragraphs: %0', [paragraphs]);

		const visibleLabels: string[] = [];
		if (this._wordsElement) {
			this._wordsElement.textContent = wordsLabel;
			visibleLabels.push(wordsLabel);
		}
		if (this._charactersElement) {
			this._charactersElement.textContent = charactersLabel;
			visibleLabels.push(charactersLabel);
		}
		if (this._paragraphsElement) {
			this._paragraphsElement.textContent = paragraphsLabel;
			visibleLabels.push(paragraphsLabel);
		}
		(this.element ?? this._hostElement)?.setAttribute('aria-label', visibleLabels.join(', '));
	}

	private _label(message: string, values: unknown[]): string {
		const locale = this.get('locale') as Locale | undefined;
		return (
			locale?.t(message, values) ??
			message.replace(/%(\d+)/g, (_match, index: string) => String(values[Number(index)] ?? ''))
		);
	}
}
