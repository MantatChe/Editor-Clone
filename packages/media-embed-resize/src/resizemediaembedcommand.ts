// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { MEDIA_EMBED_WIDTH } from './constants.js';
import { findSelectedMediaEmbed, isMediaEmbedModelElement } from './mediaembedresizeutils.js';
import { normalizeMediaEmbedWidth } from './mediaembedresizestyle.js';

export interface ResizeMediaEmbedOptions {
	readonly width?: string | null;
	readonly embed?: model.Element;
}

/** Persists a normalized media embed width on the model. */
export default class ResizeMediaEmbedCommand extends Command {
	override execute(options: ResizeMediaEmbedOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const target = options.embed ?? findSelectedMediaEmbed(editor.model);
		if (!target || !isMediaEmbedModelElement(target)) return;

		editor.model.change(writer => {
			if (options.width === null || options.width === undefined || options.width === '') {
				if (target.hasAttribute(MEDIA_EMBED_WIDTH)) writer.removeAttribute(MEDIA_EMBED_WIDTH, target);
				return;
			}
			const normalized = normalizeMediaEmbedWidth(options.width);
			if (!normalized) return;
			writer.setAttribute(MEDIA_EMBED_WIDTH, normalized, target);
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const target = findSelectedMediaEmbed(editor.model);
		return Boolean(target && isMediaEmbedModelElement(target));
	}
}
