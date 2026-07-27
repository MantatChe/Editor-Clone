// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { IMAGE_CAPTION } from './constants.js';
import { findSelectedBlockImage, getCaption } from './imagecaptionutils.js';

export interface ToggleImageCaptionOptions {
	readonly text?: string;
	readonly force?: boolean;
}

export default class ToggleImageCaptionCommand extends Command {
	override execute(options: ToggleImageCaptionOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const image = findSelectedBlockImage(editor.model);
			if (!image) return;
			const caption = getCaption(image);
			if (caption && options.force !== true) {
				writer.remove(caption);
				writer.setSelection(writer.createRangeOn(image));
				return;
			}
			if (caption) {
				writer.setSelection(writer.createPositionAt(caption, caption.maxOffset));
				return;
			}
			const next = writer.createElement(IMAGE_CAPTION);
			writer.append(next, image);
			if (options.text) writer.insertText(options.text, {}, next, 0);
			writer.setSelection(writer.createPositionAt(next, next.maxOffset));
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && findSelectedBlockImage(this.editor.model));
	}

	protected _getValue(): boolean {
		const image = this.editor ? findSelectedBlockImage(this.editor.model) : null;
		return Boolean(image && getCaption(image));
	}
}
