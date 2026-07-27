// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	IMAGE_ALT,
	IMAGE_BLOCK,
	IMAGE_INLINE,
	IMAGE_SIZES,
	IMAGE_SRC,
	IMAGE_SRCSET,
	IMAGE_UPLOAD_ERROR,
	IMAGE_UPLOAD_ID,
	IMAGE_UPLOAD_PROGRESS,
	IMAGE_UPLOAD_STATUS,
} from './constants.js';
import { normalizeAltText, normalizeImageSourceWithPolicy } from './imageutils.js';
import { readImageSourcePolicy } from './imagesourcepolicy.js';

const STALE_SOURCE_ATTRIBUTES = [
	IMAGE_SRCSET,
	IMAGE_SIZES,
	IMAGE_UPLOAD_ID,
	IMAGE_UPLOAD_STATUS,
	IMAGE_UPLOAD_PROGRESS,
	IMAGE_UPLOAD_ERROR,
	'sources',
	'ckboxImageId',
	'aspectRatio',
	'aspect-ratio',
	'aspectRatioStyle',
] as const;
const HTML_ATTRIBUTES_ATTRIBUTE = 'htmlAttributes';

export interface ReplaceImageSourceOptions {
	readonly src?: string;
	readonly alt?: string | null;
	readonly image?: model.Element;
}

/** Replaces the selected image src and clears source metadata tied to the previous URL. */
export default class ReplaceImageSourceCommand extends Command {
	override execute(options: ReplaceImageSourceOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const image = resolveTargetImage(editor.model, options.image);
		if (!image) return;
		const src = normalizeImageSourceWithPolicy(options.src, readImageSourcePolicy(editor));
		if (!src) return;

		editor.model.change(writer => {
			writer.setAttribute(IMAGE_SRC, src, image);
			if (Object.prototype.hasOwnProperty.call(options, 'alt')) {
				const alt = normalizeAltText(options.alt);
				if (alt) writer.setAttribute(IMAGE_ALT, alt, image);
				else writer.removeAttribute(IMAGE_ALT, image);
			}

			for (const attribute of STALE_SOURCE_ATTRIBUTES) {
				if (image.hasAttribute(attribute)) writer.removeAttribute(attribute, image);
			}
			clearStaleAspectRatioStyles(writer, image);
			writer.setSelection(writer.createRangeOn(image));
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && resolveTargetImage(this.editor.model, null));
	}

	protected _getValue(): string | null {
		const image = this.editor ? resolveTargetImage(this.editor.model, null) : null;
		const src = image?.getAttribute(IMAGE_SRC);
		return typeof src === 'string' && src ? src : null;
	}
}

function resolveTargetImage(document: model.Document, explicit: model.Element | null | undefined): model.Element | null {
	if (explicit && isImageElement(explicit)) return explicit;
	return findSelectedImage(document);
}

function findSelectedImage(document: model.Document): model.Element | null {
	const selected = document.selection.getSelectedElement();
	if (selected instanceof model.Element && isImageElement(selected)) return selected;
	let current: model.Element | model.DocumentFragment | null | undefined =
		document.selection.getFirstPosition()?.parent ?? null;
	while (current instanceof model.Element) {
		if (isImageElement(current)) return current;
		current = current.parent;
	}
	return null;
}

function isImageElement(element: model.Element): boolean {
	return element.name === IMAGE_BLOCK || element.name === IMAGE_INLINE;
}

function clearStaleAspectRatioStyles(writer: model.Writer, image: model.Element): void {
	const style = image.getAttribute('style');
	if (typeof style === 'string' && hasAspectRatioDeclaration(style)) {
		const nextStyle = removeAspectRatioDeclaration(style);
		if (nextStyle) writer.setAttribute('style', nextStyle, image);
		else writer.removeAttribute('style', image);
	}

	const htmlAttributes = normalizeHtmlAttributes(image.getAttribute(HTML_ATTRIBUTES_ATTRIBUTE));
	if (!htmlAttributes) return;
	const htmlStyle = htmlAttributes.style;
	if (typeof htmlStyle !== 'string' || !hasAspectRatioDeclaration(htmlStyle)) return;
	const nextStyle = removeAspectRatioDeclaration(htmlStyle);
	const nextAttributes = { ...htmlAttributes };
	if (nextStyle) nextAttributes.style = nextStyle;
	else delete nextAttributes.style;
	if (Object.keys(nextAttributes).length > 0) writer.setAttribute(HTML_ATTRIBUTES_ATTRIBUTE, nextAttributes, image);
	else writer.removeAttribute(HTML_ATTRIBUTES_ATTRIBUTE, image);
}

function hasAspectRatioDeclaration(style: string): boolean {
	return /(?:^|;)\s*aspect-ratio\s*:/i.test(style);
}

function removeAspectRatioDeclaration(style: string): string {
	return style
		.split(';')
		.map(part => part.trim())
		.filter(part => part && !/^aspect-ratio\s*:/i.test(part))
		.join(';');
}

function normalizeHtmlAttributes(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	return value as Record<string, unknown>;
}
