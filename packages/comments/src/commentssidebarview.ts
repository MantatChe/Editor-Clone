// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { CommentsRepository } from './commentsrepository.js';
import type { CommentThread, CommentsThreadTemplate } from './types.js';

export interface CommentsSidebarReplyEvent {
	readonly threadId: string;
	readonly body: string;
}

export interface CommentsSidebarResolveEvent {
	readonly threadId: string;
	readonly resolved: boolean;
}

export interface CommentsSidebarDeleteEvent {
	readonly threadId: string;
}

export interface CommentsSidebarViewOptions {
	readonly threadTemplate?: CommentsThreadTemplate;
}

/** Renderable comments sidebar with reply and resolve controls. */
export default class CommentsSidebarView extends View {
	constructor(
		private readonly _repository: CommentsRepository,
		readonly locale?: Locale,
		private readonly _options: CommentsSidebarViewOptions = {},
	) {
		super();
		this.listenTo(this._repository, 'change:threads', () => this._renderThreads());
	}

	override render(): void {
		super.render();
		this._renderThreads();
	}

	protected override createElement(): HTMLElement {
		const aside = document.createElement('aside');
		aside.className = 'ck ck-comments-sidebar';
		aside.setAttribute('aria-label', 'Comments');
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

	private _renderThreads(): void {
		if (!this.element) return;
		while (this.element.firstChild) this.element.removeChild(this.element.firstChild);

		const title = document.createElement('h2');
		title.className = 'ck-comments-sidebar__title';
		title.textContent = 'Comments';
		Object.assign(title.style, { margin: '0', fontSize: '14px' });
		this.element.append(title);

		const threads = this._repository.threads;
		if (threads.length === 0) {
			const empty = document.createElement('p');
			empty.className = 'ck-comments-sidebar__empty';
			empty.textContent = 'No comment threads.';
			Object.assign(empty.style, { margin: '0', color: '#666' });
			this.element.append(empty);
			return;
		}

		for (const thread of threads) this.element.append(this._createThreadElement(thread));
	}

	private _createThreadElement(thread: CommentThread): HTMLElement {
		const custom = this._options.threadTemplate?.(thread, {
			formatTime: isoDate => formatLocalizedSidebarTime(isoDate, this.locale),
		});
		if (custom instanceof HTMLElement) return custom;

		const article = document.createElement('article');
		article.className = 'ck-comment-thread';
		article.setAttribute('data-comment-thread-id', thread.id);
		Object.assign(article.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.5rem',
			padding: '0.625rem',
			border: '1px solid #e1e3e6',
			borderRadius: '6px',
			background: thread.resolved ? '#f7f8fa' : '#fffbe8',
		});

		const header = document.createElement('div');
		header.className = 'ck-comment-thread__header';
		Object.assign(header.style, { display: 'flex', justifyContent: 'space-between', gap: '0.5rem' });
		const id = document.createElement('strong');
		id.textContent = thread.id;
		const headerActions = document.createElement('span');
		headerActions.className = 'ck-comment-thread__header-actions';
		Object.assign(headerActions.style, { display: 'inline-flex', gap: '0.35rem', alignItems: 'center' });
		const status = document.createElement('span');
		status.className = 'ck-comment-thread__status';
		status.textContent = thread.resolved ? 'Resolved' : 'Open';
		const deleteButton = document.createElement('button');
		deleteButton.type = 'button';
		deleteButton.className = 'ck-comment-thread__delete';
		deleteButton.textContent = 'Delete';
		deleteButton.setAttribute('aria-label', `Delete comment thread ${thread.id}`);
		deleteButton.addEventListener('click', () => {
			this.fire('delete', { threadId: thread.id } satisfies CommentsSidebarDeleteEvent);
		});
		headerActions.append(status, deleteButton);
		header.append(id, headerActions);
		article.append(header);

		const list = document.createElement('ol');
		list.className = 'ck-comment-thread__comments';
		Object.assign(list.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.35rem',
			margin: '0',
			paddingLeft: '1rem',
		});
		if (thread.comments.length === 0) {
			const empty = document.createElement('li');
			empty.textContent = 'No comments yet.';
			list.append(empty);
		} else {
			for (const comment of thread.comments) {
				const item = document.createElement('li');
				const author = document.createElement('strong');
				author.className = 'ck-comment__author';
				author.textContent = comment.author.name;
				author.title = comment.author.name;
				Object.assign(author.style, {
					display: 'inline',
					minWidth: '0',
					whiteSpace: 'normal',
					overflowWrap: 'anywhere',
					wordBreak: 'break-word',
				});
				const time = document.createElement('time');
				time.className = 'ck-comment__time';
				time.dateTime = comment.createdAt;
				time.textContent = formatLocalizedSidebarTime(comment.createdAt, this.locale);
				Object.assign(time.style, { marginLeft: '0.35rem', color: '#666', fontSize: '12px' });
				const body = document.createElement('p');
				body.textContent = comment.body;
				Object.assign(body.style, { margin: '0.15rem 0 0' });
				item.append(author, time, body);
				list.append(item);
			}
		}
		article.append(list);

		const controls = document.createElement('form');
		controls.className = 'ck-comment-thread__controls';
		Object.assign(controls.style, { display: 'flex', gap: '0.35rem', alignItems: 'start' });
		const textarea = document.createElement('textarea');
		textarea.className = 'ck-comment-thread__reply';
		textarea.setAttribute('aria-label', `Reply to comment thread ${thread.id}`);
		textarea.rows = 2;
		Object.assign(textarea.style, { flex: '1 1 auto', minWidth: '0', resize: 'vertical' });
		const reply = document.createElement('button');
		reply.type = 'submit';
		reply.textContent = 'Reply';
		controls.append(textarea, reply);
		controls.addEventListener('submit', event => {
			event.preventDefault();
			const body = textarea.value.trim();
			if (!body) return;
			this.fire('reply', { threadId: thread.id, body } satisfies CommentsSidebarReplyEvent);
			textarea.value = '';
		});
		article.append(controls);

		const resolve = document.createElement('button');
		resolve.type = 'button';
		resolve.className = 'ck-comment-thread__resolve';
		resolve.textContent = thread.resolved ? 'Reopen' : 'Resolve';
		resolve.addEventListener('click', () => {
			this.fire('resolve', {
				threadId: thread.id,
				resolved: !thread.resolved,
			} satisfies CommentsSidebarResolveEvent);
		});
		article.append(resolve);

		return article;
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
