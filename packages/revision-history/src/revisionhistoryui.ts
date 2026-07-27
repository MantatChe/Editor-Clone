// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { REVISION_HISTORY_COMPONENT } from './constants.js';
import RevisionHistoryEditing from './revisionhistoryediting.js';
import RevisionHistoryView from './revisionhistoryview.js';
import type { RevisionHistoryConfig } from './types.js';

/** Registers and optionally mounts the revision-history sidebar/diff UI. */
export default class RevisionHistoryUI extends Plugin {
	static override readonly pluginName = 'RevisionHistoryUI';
	static override readonly requires = [RevisionHistoryEditing];

	private _view: RevisionHistoryView | null = null;

	override init(): void {
		const ui = getEditorUI(this.editor);
		if (ui && !ui.componentFactory.has(REVISION_HISTORY_COMPONENT)) {
			ui.componentFactory.add(REVISION_HISTORY_COMPONENT, locale => this._createView(locale));
		}
	}

	override afterInit(): void {
		const container = readRevisionHistoryContainer(this.editor.config.get('revisionHistory'));
		if (container) container.appendChild(this.element);
	}

	get element(): HTMLElement {
		const view = this._ensureView();
		if (!view.isRendered) view.render();
		return view.element!;
	}

	override destroy(): void {
		this._view?.destroy();
		this._view = null;
		super.destroy();
	}

	private _ensureView(): RevisionHistoryView {
		if (!this._view || this._view.isDestroyed) this._view = this._createView(this.editor.locale);
		return this._view;
	}

	private _createView(locale: ConstructorParameters<typeof RevisionHistoryView>[1]): RevisionHistoryView {
		const editing = this.editor.plugins.get('RevisionHistoryEditing') as RevisionHistoryEditing | undefined;
		if (!editing) throw new Error('RevisionHistoryUI requires RevisionHistoryEditing');
		const view = new RevisionHistoryView(editing.repository, locale);
		view.on('save', (_info, event) => {
			const payload = event as { name: string };
			this.editor.execute('saveRevision', payload);
		});
		view.on('restore', (_info, event) => {
			const payload = event as { revisionId: string };
			this.editor.execute('restoreRevision', payload);
		});
		view.on('compare', (_info, event) => {
			const payload = event as { fromRevisionId: string; toRevisionId: string };
			this.editor.execute('compareRevisions', payload);
		});
		return view;
	}
}

function readRevisionHistoryContainer(raw: unknown): HTMLElement | null {
	const value = raw && typeof raw === 'object' ? (raw as RevisionHistoryConfig) : {};
	return isHTMLElementLike(value.container) ? value.container : null;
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
