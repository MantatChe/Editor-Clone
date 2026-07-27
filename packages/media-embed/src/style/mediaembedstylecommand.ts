// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { DEFAULT_MEDIA_EMBED_STYLE_VALUE, MEDIA_EMBED_STYLE } from './constants.js';
import {
	getMediaEmbedStyleDefinitionByName,
	normalizeMediaEmbedStyleValue,
	readMediaEmbedStyleDefinitions,
} from './mediaembedstyleconfig.js';
import { findSelectedMediaEmbed } from './mediaembedstyleutils.js';

export interface MediaEmbedStyleCommandExecuteOptions {
	readonly value?: string;
}

/** Applies or clears a named media embed display preset on the selected media widget. */
export default class MediaEmbedStyleCommand extends Command {
	override execute(options: MediaEmbedStyleCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const definitions = readMediaEmbedStyleDefinitions(editor);
		const value = normalizeMediaEmbedStyleValue(
			options.value ?? this.value ?? DEFAULT_MEDIA_EMBED_STYLE_VALUE,
			definitions,
		);
		const definition = getMediaEmbedStyleDefinitionByName(definitions, value);

		editor.model.change(writer => {
			const embed = findSelectedMediaEmbed(editor.model);
			if (!embed) return;

			if (value === DEFAULT_MEDIA_EMBED_STYLE_VALUE || !definition) {
				writer.removeAttribute(MEDIA_EMBED_STYLE, embed);
				writer.setSelection(writer.createRangeOn(embed));
				return;
			}

			const current = embed.getAttribute(MEDIA_EMBED_STYLE);
			if (current === value) {
				writer.removeAttribute(MEDIA_EMBED_STYLE, embed);
			} else {
				writer.setAttribute(MEDIA_EMBED_STYLE, value, embed);
			}
			writer.setSelection(writer.createRangeOn(embed));
		});

		this.refresh();
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && findSelectedMediaEmbed(this.editor.model));
	}

	protected _getValue(): string {
		const editor = this.editor;
		if (!editor) return DEFAULT_MEDIA_EMBED_STYLE_VALUE;
		const embed = findSelectedMediaEmbed(editor.model);
		if (!embed) return DEFAULT_MEDIA_EMBED_STYLE_VALUE;
		const current = embed.getAttribute(MEDIA_EMBED_STYLE);
		return typeof current === 'string' && current ? current : DEFAULT_MEDIA_EMBED_STYLE_VALUE;
	}
}
