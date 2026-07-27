// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { TRACK_CHANGES_SIDEBAR_COMPONENT } from './constants.js';
import TrackChangesEditing from './trackchangesediting.js';
import TrackChangesSidebarView from './trackchangessidebarview.js';
import type { TrackChangesConfig } from './types.js';

/** Registers and optionally mounts the track changes sidebar UI. */
export default class TrackChangesUI extends Plugin {
	static override readonly pluginName = 'TrackChangesUI';
	static override readonly requires = [TrackChangesEditing];

	private _sidebar: TrackChangesSidebarView | null = null;

	override init(): void {
		const ui = getEditorUI(this.editor);
		if (ui && !ui.componentFactory.has(TRACK_CHANGES_SIDEBAR_COMPONENT)) {
			ui.componentFactory.add(TRACK_CHANGES_SIDEBAR_COMPONENT, locale => this._createSidebar(locale));
		}
	}

	override afterInit(): void {
		const container = readTrackChangesContainer(this.editor.config.get('trackChanges'));
		if (container) container.appendChild(this.sidebarElement);
	}

	get sidebarElement(): HTMLElement {
		const sidebar = this._ensureSidebar();
		if (!sidebar.isRendered) sidebar.render();
		return sidebar.element!;
	}

	override destroy(): void {
		this._sidebar?.destroy();
		this._sidebar = null;
		super.destroy();
	}

	private _ensureSidebar(): TrackChangesSidebarView {
		if (!this._sidebar || this._sidebar.isDestroyed) this._sidebar = this._createSidebar(this.editor.locale);
		return this._sidebar;
	}

	private _createSidebar(locale: ConstructorParameters<typeof TrackChangesSidebarView>[1]): TrackChangesSidebarView {
		const editing = this.editor.plugins.get('TrackChangesEditing') as TrackChangesEditing | undefined;
		if (!editing) throw new Error('TrackChangesUI requires TrackChangesEditing');
		const sidebar = new TrackChangesSidebarView(editing.repository, locale);
		sidebar.on('accept', (_info, event) => {
			const payload = event as { suggestionId: string };
			this.editor.execute('acceptSuggestion', payload);
		});
		sidebar.on('reject', (_info, event) => {
			const payload = event as { suggestionId: string };
			this.editor.execute('rejectSuggestion', payload);
		});
		sidebar.on('resolveConflict', (_info, event) => {
			const payload = event as { winnerId: string; loserIds?: readonly string[] };
			this.editor.execute('resolveSuggestionConflict', payload);
		});
		return sidebar;
	}
}

function readTrackChangesContainer(raw: unknown): HTMLElement | null {
	const value = raw && typeof raw === 'object' ? (raw as TrackChangesConfig) : {};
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
