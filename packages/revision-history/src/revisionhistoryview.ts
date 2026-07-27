// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { RevisionHistoryRepository } from './revisionhistoryrepository.js';
import type { Revision, RevisionDiffOperation, RevisionDiffResult } from './types.js';

export interface RevisionHistorySaveEvent {
	readonly name: string;
}

export interface RevisionHistoryRestoreEvent {
	readonly revisionId: string;
}

export interface RevisionHistoryCompareEvent {
	readonly fromRevisionId: string;
	readonly toRevisionId: string;
}

/** Renderable revision-history sidebar with manual save, compare, restore, and diff controls. */
export default class RevisionHistoryView extends View {
	constructor(
		private readonly _repository: RevisionHistoryRepository,
		readonly locale?: Locale,
	) {
		super();
		this.listenTo(this._repository, 'change:revisions', () => this._render());
		this.listenTo(this._repository, 'change:currentDiff', () => this._render());
	}

	override render(): void {
		super.render();
		this._render();
	}

	protected override createElement(): HTMLElement {
		const aside = document.createElement('aside');
		aside.className = 'ck ck-revision-history';
		aside.setAttribute('aria-label', 'Revision history');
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

	private _render(): void {
		if (!this.element) return;
		while (this.element.firstChild) this.element.removeChild(this.element.firstChild);

		const title = document.createElement('h2');
		title.className = 'ck-revision-history__title';
		title.textContent = 'Revision history';
		Object.assign(title.style, { margin: '0', fontSize: '14px' });
		this.element.append(title);
		this.element.append(this._createSaveForm());
		this.element.append(this._createRevisionList());
		const diff = this._repository.currentDiff;
		if (diff) this.element.append(this._createDiffElement(diff));
	}

	private _createSaveForm(): HTMLElement {
		const form = document.createElement('form');
		form.className = 'ck-revision-history__save-form';
		Object.assign(form.style, { display: 'flex', gap: '0.35rem', alignItems: 'center' });
		const input = document.createElement('input');
		input.className = 'ck-revision-history__revision-name';
		input.type = 'text';
		input.placeholder = 'Revision name';
		input.setAttribute('aria-label', 'Revision name');
		Object.assign(input.style, { flex: '1 1 auto', minWidth: '0' });
		const save = document.createElement('button');
		save.type = 'submit';
		save.textContent = 'Save revision';
		form.append(input, save);
		form.addEventListener('submit', event => {
			event.preventDefault();
			const name = input.value.trim();
			if (!name) return;
			this.fire('save', { name } satisfies RevisionHistorySaveEvent);
			input.value = '';
		});
		return form;
	}

	private _createRevisionList(): HTMLElement {
		const section = document.createElement('section');
		section.className = 'ck-revision-history__list-section';
		const revisions = this._repository.revisions;
		if (revisions.length === 0) {
			const empty = document.createElement('p');
			empty.className = 'ck-revision-history__empty';
			empty.textContent = 'No revisions yet.';
			Object.assign(empty.style, { margin: '0', color: '#666' });
			section.append(empty);
			return section;
		}

		const list = document.createElement('ol');
		list.className = 'ck-revision-history__revisions';
		Object.assign(list.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.5rem',
			margin: '0',
			paddingLeft: '1rem',
		});
		for (let index = 0; index < revisions.length; index++) {
			list.append(this._createRevisionListItem(revisions[index]!, revisions[index - 1] ?? null));
		}
		section.append(list);
		return section;
	}

	private _createRevisionListItem(revision: Revision, previous: Revision | null): HTMLElement {
		const item = document.createElement('li');
		item.className = 'ck-revision-history__revision';
		item.setAttribute('data-revision-id', revision.id);
		Object.assign(item.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.35rem',
			padding: '0.5rem',
			border: '1px solid #e1e3e6',
			borderRadius: '6px',
			background: revision.automatic ? '#f7f8fa' : '#fffbe8',
		});

		const heading = document.createElement('strong');
		heading.textContent = revision.name;
		item.append(heading);
		const meta = document.createElement('p');
		meta.className = 'ck-revision-history__meta';
		meta.textContent = `${revision.automatic ? 'Automatic' : 'Manual'} · ${revision.author.name} · ${revision.createdAt}`;
		Object.assign(meta.style, { margin: '0', color: '#555' });
		item.append(meta);
		if (revision.reason) {
			const reason = document.createElement('p');
			reason.className = 'ck-revision-history__reason';
			reason.textContent = `Reason: ${revision.reason}`;
			Object.assign(reason.style, { margin: '0', color: '#555' });
			item.append(reason);
		}

		const controls = document.createElement('div');
		controls.className = 'ck-revision-history__revision-controls';
		Object.assign(controls.style, { display: 'flex', gap: '0.35rem', flexWrap: 'wrap' });
		const restore = document.createElement('button');
		restore.type = 'button';
		restore.className = 'ck-revision-history__restore';
		restore.textContent = 'Restore';
		restore.addEventListener('click', () =>
			this.fire('restore', { revisionId: revision.id } satisfies RevisionHistoryRestoreEvent),
		);
		controls.append(restore);
		if (previous) {
			const compare = document.createElement('button');
			compare.type = 'button';
			compare.className = 'ck-revision-history__compare-previous';
			compare.textContent = 'Compare previous';
			compare.addEventListener('click', () =>
				this.fire('compare', {
					fromRevisionId: previous.id,
					toRevisionId: revision.id,
				} satisfies RevisionHistoryCompareEvent),
			);
			controls.append(compare);
		}
		item.append(controls);
		return item;
	}

	private _createDiffElement(diff: RevisionDiffResult): HTMLElement {
		const section = document.createElement('section');
		section.className = 'ck-revision-history__diff';
		Object.assign(section.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.5rem',
			padding: '0.625rem',
			border: '1px solid #b9d6ff',
			borderRadius: '6px',
			background: '#f5f9ff',
		});
		const heading = document.createElement('h3');
		heading.textContent = `Diff: ${diff.from.name} → ${diff.to.name}`;
		Object.assign(heading.style, { margin: '0', fontSize: '13px' });
		section.append(heading);
		const stats = document.createElement('p');
		stats.className = 'ck-revision-history__diff-stats';
		stats.textContent = `+${diff.stats.addedCharacters} / -${diff.stats.deletedCharacters} / =${diff.stats.unchangedCharacters}`;
		Object.assign(stats.style, { margin: '0', color: '#555' });
		section.append(stats);
		const pre = document.createElement('pre');
		pre.className = 'ck-revision-history__diff-output';
		Object.assign(pre.style, {
			margin: '0',
			whiteSpace: 'pre-wrap',
			wordBreak: 'break-word',
			font: '12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace',
		});
		for (const operation of diff.operations) pre.append(this._createDiffOperationElement(operation));
		section.append(pre);
		return section;
	}

	private _createDiffOperationElement(operation: RevisionDiffOperation): HTMLElement | Text {
		if (operation.type === 'equal') return document.createTextNode(operation.text);
		const element = document.createElement(operation.type === 'insert' ? 'ins' : 'del');
		element.className = `ck-revision-history__diff-${operation.type}`;
		element.textContent = operation.text;
		Object.assign(element.style, {
			background: operation.type === 'insert' ? '#dff7df' : '#ffe3e3',
			textDecoration: operation.type === 'insert' ? 'none' : 'line-through',
		});
		return element;
	}
}
