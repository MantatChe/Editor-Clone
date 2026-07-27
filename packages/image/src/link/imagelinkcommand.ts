// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { LINK_HREF, normalizeLinkHref } from '@editor-clone/link';
import { findSelectedBlockImage } from './imagelinkutils.js';

export interface LinkImageExecuteOptions {
	readonly href?: string | null;
}

/** Sets or clears linkHref on the selected block image. */
export default class LinkImageCommand extends Command {
	override execute(options: LinkImageExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const hrefInput = Object.prototype.hasOwnProperty.call(options, 'href') ? options.href : this.value;
		const normalized = normalizeLinkHref(hrefInput ?? null);

		editor.model.change(writer => {
			const image = findSelectedBlockImage(editor.model);
			if (!image) return;
			if (!normalized) writer.removeAttribute(LINK_HREF, image);
			else writer.setAttribute(LINK_HREF, normalized, image);
			writer.setSelection(writer.createRangeOn(image));
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && findSelectedBlockImage(this.editor.model));
	}

	protected _getValue(): string | null {
		const image = this.editor ? findSelectedBlockImage(this.editor.model) : null;
		if (!image) return null;
		const href = image.getAttribute(LINK_HREF);
		return typeof href === 'string' && href ? href : null;
	}
}
