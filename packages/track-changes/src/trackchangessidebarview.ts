// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { TrackChangesRepository } from './trackchangesrepository.js';
import type { Suggestion } from './types.js';

export interface TrackChangesAcceptEvent {
	readonly suggestionId: string;
}

export interface TrackChangesRejectEvent {
	readonly suggestionId: string;
}

export interface TrackChangesResolveConflictEvent {
	readonly winnerId: string;
	readonly loserIds?: readonly string[];
}

/** Renderable track changes sidebar with accept, reject, and conflict-resolution controls. */
export default class TrackChangesSidebarView extends View {
	constructor(
		private readonly _repository: TrackChangesRepository,
		readonly locale?: Locale,
	) {
		super();
		this.listenTo(this._repository, 'change:suggestions', () => this._renderSuggestions());
	}

	override render(): void {
		super.render();
		this._renderSuggestions();
	}

	protected override createElement(): HTMLElement {
		const aside = document.createElement('aside');
		aside.className = 'ck ck-track-changes-sidebar';
		aside.setAttribute('aria-label', 'Track changes');
		Object.assign(aside.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.75rem',
			boxSizing: 'border-box',
			padding: '0.75rem',
			border: '1px solid #ccced1',
			borderRadius: '6px',
			background: '#fff',
			color: '#222',
			font: '13px/1.4 system-ui, sans-serif',
		});
		return aside;
	}

	private _renderSuggestions(): void {
		if (!this.element) return;
		while (this.element.firstChild) this.element.removeChild(this.element.firstChild);

		const title = document.createElement('h2');
		title.className = 'ck-track-changes-sidebar__title';
		title.textContent = 'Track changes';
		Object.assign(title.style, { margin: '0', fontSize: '14px' });
		this.element.append(title);

		const suggestions = this._repository.suggestions;
		if (suggestions.length === 0) {
			const empty = document.createElement('p');
			empty.className = 'ck-track-changes-sidebar__empty';
			empty.textContent = 'No suggestions.';
			Object.assign(empty.style, { margin: '0', color: '#666' });
			this.element.append(empty);
			return;
		}

		for (const suggestion of suggestions) this.element.append(this._createSuggestionElement(suggestion));
	}

	private _createSuggestionElement(suggestion: Suggestion): HTMLElement {
		const article = document.createElement('article');
		article.className = 'ck-suggestion-card';
		article.setAttribute('data-suggestion-id', suggestion.id);
		Object.assign(article.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.5rem',
			padding: '0.625rem',
			border: '1px solid #e1e3e6',
			borderRadius: '6px',
			background: suggestion.status === 'pending' ? '#fffbe8' : '#f7f8fa',
		});

		const header = document.createElement('div');
		header.className = 'ck-suggestion-card__header';
		Object.assign(header.style, { display: 'flex', justifyContent: 'space-between', gap: '0.5rem' });
		const id = document.createElement('strong');
		id.textContent = `${suggestion.type}: ${suggestion.id}`;
		const status = document.createElement('span');
		status.className = 'ck-suggestion-card__status';
		status.textContent = suggestion.status;
		header.append(id, status);
		article.append(header);

		const author = document.createElement('p');
		author.className = 'ck-suggestion-card__author';
		author.textContent = `By ${suggestion.author.name}`;
		Object.assign(author.style, { margin: '0', color: '#555' });
		article.append(author);

		const time = document.createElement('time');
		time.className = 'ck-suggestion-card__time';
		time.dateTime = suggestion.createdAt;
		time.textContent = formatLocalizedSidebarTime(suggestion.createdAt, this.locale);
		Object.assign(time.style, { color: '#666', fontSize: '12px' });
		article.append(time);

		const body = document.createElement('p');
		body.className = 'ck-suggestion-card__body';
		body.textContent = this._describeSuggestion(suggestion);
		Object.assign(body.style, { margin: '0' });
		article.append(body);

		if (suggestion.conflictsWith.length > 0) {
			const conflicts = document.createElement('p');
			conflicts.className = 'ck-suggestion-card__conflicts';
			conflicts.textContent = `Conflicts: ${suggestion.conflictsWith.join(', ')}`;
			Object.assign(conflicts.style, { margin: '0', color: '#8a4b00' });
			article.append(conflicts);
		}

		if (suggestion.resolution) {
			const resolution = document.createElement('p');
			resolution.className = 'ck-suggestion-card__resolution';
			resolution.textContent = `Resolution: ${suggestion.resolution}`;
			Object.assign(resolution.style, { margin: '0', color: '#555' });
			article.append(resolution);
		}

		if (suggestion.status === 'pending') article.append(this._createControls(suggestion));
		return article;
	}

	private _createControls(suggestion: Suggestion): HTMLElement {
		const controls = document.createElement('div');
		controls.className = 'ck-suggestion-card__controls';
		Object.assign(controls.style, { display: 'flex', gap: '0.35rem', flexWrap: 'wrap' });

		const accept = document.createElement('button');
		accept.type = 'button';
		accept.className = 'ck-suggestion-card__accept';
		accept.textContent = 'Accept';
		accept.addEventListener('click', () =>
			this.fire('accept', { suggestionId: suggestion.id } satisfies TrackChangesAcceptEvent),
		);
		controls.append(accept);

		const reject = document.createElement('button');
		reject.type = 'button';
		reject.className = 'ck-suggestion-card__reject';
		reject.textContent = 'Reject';
		reject.addEventListener('click', () =>
			this.fire('reject', { suggestionId: suggestion.id } satisfies TrackChangesRejectEvent),
		);
		controls.append(reject);

		if (suggestion.conflictsWith.length > 0) {
			const resolve = document.createElement('button');
			resolve.type = 'button';
			resolve.className = 'ck-suggestion-card__resolve-conflict';
			resolve.textContent = 'Accept and reject conflicts';
			resolve.addEventListener('click', () =>
				this.fire('resolveConflict', {
					winnerId: suggestion.id,
					loserIds: suggestion.conflictsWith,
				} satisfies TrackChangesResolveConflictEvent),
			);
			controls.append(resolve);
		}
		return controls;
	}

	private _describeSuggestion(suggestion: Suggestion): string {
		if (suggestion.type === 'insertion') return `Insert: ${suggestion.proposedText ?? ''}`;
		if (suggestion.type === 'attribute') return 'Format attribute change';
		return `Delete: ${suggestion.originalText ?? ''}`;
	}
}

function formatLocalizedSidebarTime(isoDate: string, locale?: Locale): string {
	const date = new Date(isoDate);
	if (!Number.isFinite(date.getTime())) return '';
	const language = locale?.uiLanguage || 'en';
	const time = new Intl.DateTimeFormat(language, {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	}).format(date);
	if (isSameLocalDate(date, new Date())) {
		return `${localizedTodayLabel(language)} ${time}`;
	}
	return new Intl.DateTimeFormat(language, {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	}).format(date);
}

function localizedTodayLabel(language: string): string {
	const normalized = language.toLowerCase();
	if (normalized.startsWith('zh')) return '今天';
	return 'Today';
}

function isSameLocalDate(left: Date, right: Date): boolean {
	return (
		left.getFullYear() === right.getFullYear() &&
		left.getMonth() === right.getMonth() &&
		left.getDate() === right.getDate()
	);
}
