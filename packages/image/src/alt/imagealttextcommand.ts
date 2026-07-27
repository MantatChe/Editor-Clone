// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { IMAGE_ALT } from '../constants.js';
import { normalizeAltText } from '../imageutils.js';
import { findSelectedImage, isMissingAltText, readImageAltValue } from './imagealtutils.js';

export interface ImageAltTextExecuteOptions {
	readonly alt?: string;
}

export interface ImageAltTextCommandValue {
	readonly alt: string;
	readonly missing: boolean;
}

/** Sets or clears the alt attribute on the selected block or inline image. */
export default class ImageAltTextCommand extends Command {
	override execute(options: ImageAltTextExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor || options.alt === undefined) return;
		const image = findSelectedImage(editor.model);
		if (!image) return;

		editor.model.change(writer => {
			const alt = normalizeAltText(options.alt);
			if (alt) writer.setAttribute(IMAGE_ALT, alt, image);
			else writer.removeAttribute(IMAGE_ALT, image);
			writer.setSelection(writer.createRangeOn(image));
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && findSelectedImage(this.editor.model));
	}

	protected _getValue(): ImageAltTextCommandValue {
		const image = this.editor ? findSelectedImage(this.editor.model) : null;
		if (!image) return { alt: '', missing: false };
		return { alt: readImageAltValue(image), missing: isMissingAltText(image) };
	}
}
