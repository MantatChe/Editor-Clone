// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { COMMENTS_SIDEBAR_COMPONENT } from './constants.js';
import CommentsEditing from './commentsediting.js';
import CommentsSidebarView from './commentssidebarview.js';
import type { CommentsConfig, CommentsContainerTarget } from './types.js';

/** Registers and optionally mounts the comments sidebar UI. */
export default class CommentsUI extends Plugin {
	static override readonly pluginName = 'CommentsUI';
	static override readonly requires = [CommentsEditing];

	private _sidebar: CommentsSidebarView | null = null;

	override init(): void {
		const ui = getEditorUI(this.editor);
		if (ui && !ui.componentFactory.has(COMMENTS_SIDEBAR_COMPONENT)) {
			ui.componentFactory.add(COMMENTS_SIDEBAR_COMPONENT, locale => this._createSidebar(locale));
		}
	}

	override afterInit(): void {
		this.attachToContainer(readCommentsContainerTarget(this.editor.config.get('comments')));
	}

	get sidebarElement(): HTMLElement {
		const sidebar = this._ensureSidebar();
		if (!sidebar.isRendered) sidebar.render();
		return sidebar.element!;
	}

	attachToContainer(target: CommentsContainerTarget): boolean {
		const container = resolveCommentsContainer(target);
		if (!container) return false;
		container.appendChild(this.sidebarElement);
		return true;
	}

	override destroy(): void {
		this._sidebar?.destroy();
		this._sidebar = null;
		super.destroy();
	}

	private _ensureSidebar(): CommentsSidebarView {
		if (!this._sidebar || this._sidebar.isDestroyed) this._sidebar = this._createSidebar(this.editor.locale);
		return this._sidebar;
	}

	private _createSidebar(locale: ConstructorParameters<typeof CommentsSidebarView>[1]): CommentsSidebarView {
		const editing = this.editor.plugins.get('CommentsEditing') as CommentsEditing | undefined;
		if (!editing) throw new Error('CommentsUI requires CommentsEditing');
		const config = readCommentsConfig(this.editor.config.get('comments'));
		const sidebar = new CommentsSidebarView(editing.repository, locale, {
			threadTemplate: config.sidebar?.threadTemplate ?? config.threadTemplate,
		});
		sidebar.on('reply', (_info, event) => {
			const payload = event as { threadId: string; body: string };
			this.editor.execute('replyCommentThread', payload);
		});
		sidebar.on('resolve', (_info, event) => {
			const payload = event as { threadId: string; resolved: boolean };
			this.editor.execute('resolveCommentThread', payload);
		});
		sidebar.on('delete', (_info, event) => {
			const payload = event as { threadId: string };
			this.editor.execute('removeCommentThread', payload);
		});
		return sidebar;
	}
}

function readCommentsContainerTarget(raw: unknown): CommentsContainerTarget {
	const value = readCommentsConfig(raw);
	return value.sidebar?.container ?? value.container ?? null;
}

function readCommentsConfig(raw: unknown): CommentsConfig {
	return raw && typeof raw === 'object' ? (raw as CommentsConfig) : {};
}

function resolveCommentsContainer(target: CommentsContainerTarget): HTMLElement | null {
	if (typeof target === 'function') return resolveCommentsContainer(target() ?? null);
	if (isHTMLElementLike(target)) return target;
	if (target && typeof target === 'object' && 'current' in target) {
		return isHTMLElementLike(target.current) ? target.current : null;
	}
	return null;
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
