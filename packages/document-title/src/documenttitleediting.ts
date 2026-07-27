// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { FullPageHtmlEditing } from '@editor-clone/full-page-html';
import DocumentTitleCommand from './documenttitlecommand.js';
import DocumentTitleDataProcessor from './documenttitledataprocessor.js';
import { DOCUMENT_TITLE_COMMAND } from './constants.js';
import { inferDocumentTitleFromFirstHeading, normalizeDocumentTitle } from './documenttitleutils.js';

export interface DocumentTitleConfig {
	/** Initial title. `undefined` keeps auto-title mode; `null` forces no title. */
	readonly title?: string | null;
	/** Infer title from the first heading when no manual/full-page title is present. Defaults to true. */
	readonly inferFromHeading?: boolean;
	/** Called whenever the observable title changes. */
	readonly onUpdate?: (title: string | null) => void;
}

type TitleMode = 'auto' | 'manual';

interface NormalizedDocumentTitleConfig {
	readonly title: string | null | undefined;
	readonly inferFromHeading: boolean;
	readonly onUpdate: ((title: string | null) => void) | null;
}

/** Tracks document-title metadata and keeps full-page HTML `<title>` synchronized. */
export default class DocumentTitleEditing extends Plugin {
	static override readonly pluginName = 'DocumentTitleEditing';
	static override readonly requires = [FullPageHtmlEditing];

	private _mode: TitleMode = 'auto';
	private _onUpdate: ((title: string | null) => void) | null = null;
	private _inferFromHeading = true;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			documentTitle: {
				inferFromHeading: true,
				onUpdate: undefined,
			} satisfies DocumentTitleConfig,
		});

		const config = readDocumentTitleConfig(editor.config.get('documentTitle'));
		this._inferFromHeading = config.inferFromHeading;
		this._onUpdate = config.onUpdate;
		this._mode = config.title === undefined ? 'auto' : 'manual';
		this.set({ title: config.title ?? null });

		editor.data.useProcessor(
			new DocumentTitleDataProcessor(editor.data.processor, {
				onTitleFromData: title => this.setTitleFromData(title),
				getTitle: () => this.title,
			}),
		);
		editor.addCommand(DOCUMENT_TITLE_COMMAND, new DocumentTitleCommand());
		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			if (shouldRefreshAutoTitle(args[0] as model.ChangeDataPayload | undefined)) {
				this._refreshAutoTitle();
			}
		});
	}

	override afterInit(): void {
		this._refreshAutoTitle(true);
	}

	get title(): string | null {
		return normalizeDocumentTitle(this.get('title'));
	}

	/** Force manual title metadata; pass null to keep full-page output title-free. */
	setManualTitle(title: string | null): void {
		this._mode = 'manual';
		this._setTitle(title);
	}

	/** Use title discovered in full-page input. Missing title resets to heading-based auto mode. */
	setTitleFromData(title: string | null): void {
		if (title) {
			this._mode = 'manual';
			this._setTitle(title);
			return;
		}
		this._mode = 'auto';
		this._refreshAutoTitle(true);
	}

	private _refreshAutoTitle(force = false): void {
		if (this._mode !== 'auto') return;
		this._setTitle(this._inferFromHeading ? inferDocumentTitleFromFirstHeading(this.editor) : null, force);
	}

	private _setTitle(title: string | null, force = false): void {
		const normalized = normalizeDocumentTitle(title);
		const previous = this.title;
		this.set({ title: normalized });
		this.editor.commands.get(DOCUMENT_TITLE_COMMAND)?.refresh();
		if (force || previous !== normalized) this._onUpdate?.(normalized);
	}
}

function shouldRefreshAutoTitle(payload: model.ChangeDataPayload | undefined): boolean {
	if (!payload || payload.isDocumentReset) return true;
	return payload.changes.some(change => {
		if ('name' in change && typeof change.name === 'string' && isHeadingModelName(change.name)) return true;
		if ('name' in change && change.name === '$text') {
			const parent = 'position' in change ? change.position.parent : null;
			return parent instanceof model.Element && isHeadingModelName(parent.name);
		}
		return false;
	});
}

function isHeadingModelName(name: string): boolean {
	return /^heading[1-6]$/.test(name);
}

function readDocumentTitleConfig(raw: unknown): NormalizedDocumentTitleConfig {
	const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
	const hasTitle = Object.prototype.hasOwnProperty.call(value, 'title') && value.title !== undefined;
	return {
		title: hasTitle ? normalizeDocumentTitle(value.title) : undefined,
		inferFromHeading: value.inferFromHeading !== false,
		onUpdate: typeof value.onUpdate === 'function' ? (value.onUpdate as (title: string | null) => void) : null,
	};
}
