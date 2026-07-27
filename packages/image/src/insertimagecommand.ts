// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	IMAGE_ALT,
	IMAGE_BLOCK,
	IMAGE_INLINE,
	IMAGE_LOADING,
	IMAGE_LONGDESC,
	IMAGE_HEIGHT_ATTRIBUTE,
	IMAGE_SIZES,
	IMAGE_SRC,
	IMAGE_SRCSET,
	IMAGE_UPLOAD_ERROR,
	IMAGE_UPLOAD_ID,
	IMAGE_UPLOAD_PROGRESS,
	IMAGE_UPLOAD_STATUS,
	IMAGE_WIDTH_ATTRIBUTE,
	type ImageUploadStatus,
} from './constants.js';
import {
	normalizeAltText,
	normalizeImageDimensionAttribute,
	normalizeImageLoading,
	normalizeImageLongdesc,
	normalizeImageSizes,
	normalizeImageSource,
	normalizeImageSourceWithPolicy,
	normalizeImageSrcset,
} from './imageutils.js';
import { readImageSourcePolicy } from './imagesourcepolicy.js';

const IMAGE_RESIZE_WIDTH_ATTRIBUTE = 'width';

export interface InsertImageOptions {
	readonly src?: string;
	readonly alt?: string;
	readonly srcset?: string;
	readonly sizes?: string;
	readonly loading?: 'lazy' | 'eager' | string;
	readonly longdesc?: string;
	readonly width?: string | number;
	readonly height?: string | number;
	readonly inline?: boolean;
	readonly uploadId?: string;
	readonly uploadStatus?: ImageUploadStatus;
	readonly uploadProgress?: number;
	readonly uploadError?: string;
	readonly undoGroup?: string | null;
}

export interface ImageInsertOptions {
	readonly source?: string | InsertImageOptions | ReadonlyArray<string | InsertImageOptions>;
	readonly src?: string;
	readonly alt?: string;
	readonly longdesc?: string;
	readonly inline?: boolean;
}

/** Inserts a block or inline image at the current selection. */
export class InsertImageCommand extends Command {
	override execute(options: InsertImageOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const sourcePolicy = readImageSourcePolicy(editor);
		const src = normalizeImageSourceWithPolicy(options.src, sourcePolicy);
		if (!src) return;
		const inline = options.inline === true;
		const attrs: Record<string, unknown> = { [IMAGE_SRC]: src };
		const alt = normalizeAltText(options.alt);
		if (alt) attrs[IMAGE_ALT] = alt;
		const srcset = normalizeImageSrcset(options.srcset, sourcePolicy);
		if (srcset) attrs[IMAGE_SRCSET] = srcset;
		const sizes = normalizeImageSizes(options.sizes);
		if (sizes) attrs[IMAGE_SIZES] = sizes;
		const loading = normalizeImageLoading(options.loading);
		if (loading) attrs[IMAGE_LOADING] = loading;
		const longdesc = normalizeImageLongdesc(options.longdesc);
		if (longdesc) attrs[IMAGE_LONGDESC] = longdesc;
		const widthAttribute = normalizeImageDimensionAttribute(options.width);
		if (widthAttribute) attrs[IMAGE_WIDTH_ATTRIBUTE] = widthAttribute;
		const heightAttribute = normalizeImageDimensionAttribute(options.height);
		if (heightAttribute) attrs[IMAGE_HEIGHT_ATTRIBUTE] = heightAttribute;
		const resizeWidth = !inline ? normalizeDefaultInsertedResizeWidth(editor.config.get('image.resize.defaultInsertedWidth')) : null;
		if (resizeWidth && editor.model.schema.checkAttribute(IMAGE_BLOCK, IMAGE_RESIZE_WIDTH_ATTRIBUTE)) {
			attrs[IMAGE_RESIZE_WIDTH_ATTRIBUTE] = resizeWidth;
		}
		const uploadAttrs = normalizeUploadAttributes(options);
		Object.assign(attrs, uploadAttrs);

		editor.model.change(
			writer => {
				if (inline) {
					insertInlineImage(editor.model, writer, attrs);
					return;
				}
				insertBlockImage(editor.model, writer, attrs);
			},
			options.undoGroup ? { undoGroup: options.undoGroup } : undefined,
		);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		const position = selection.getFirstPosition();
		if (!position) return false;
		const inlineParent = position.parent;
		if (editor.model.schema.checkChild(inlineParent, IMAGE_INLINE)) return true;
		return Boolean(findBlockInsertionPosition(editor.model, selection, null));
	}
}

/** Reference Editor-compatible imageInsert alias that accepts one or many sources. */
export class ImageInsertCommand extends InsertImageCommand {
	override execute(options: ImageInsertOptions = {}): void {
		const sources = normalizeImageInsertSources(options);
		for (const source of sources) super.execute(source);
	}
}

function normalizeImageInsertSources(options: ImageInsertOptions): InsertImageOptions[] {
	const raw = options.source ?? (options.src ? options : []);
	const items = Array.isArray(raw) ? raw : [raw];
	const out: InsertImageOptions[] = [];
	for (const item of items) {
		if (typeof item === 'string') {
			out.push({ src: item, alt: options.alt, longdesc: options.longdesc, inline: options.inline });
			continue;
		}
		if (!item || typeof item !== 'object') continue;
		out.push({
			...item,
			inline: item.inline ?? options.inline,
		});
	}
	return out;
}

function normalizeUploadAttributes(options: InsertImageOptions): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	if (typeof options.uploadId === 'string' && options.uploadId.trim()) {
		attrs[IMAGE_UPLOAD_ID] = options.uploadId.trim().slice(0, 128);
	}
	if (isImageUploadStatus(options.uploadStatus)) {
		attrs[IMAGE_UPLOAD_STATUS] = options.uploadStatus;
	}
	if (typeof options.uploadProgress === 'number' && Number.isFinite(options.uploadProgress)) {
		attrs[IMAGE_UPLOAD_PROGRESS] = Math.max(0, Math.min(100, Math.round(options.uploadProgress)));
	}
	const error = normalizeAltText(options.uploadError);
	if (error) attrs[IMAGE_UPLOAD_ERROR] = error;
	return attrs;
}

function isImageUploadStatus(value: unknown): value is ImageUploadStatus {
	return value === 'uploading' || value === 'complete' || value === 'error' || value === 'aborted';
}

function normalizeDefaultInsertedResizeWidth(value: unknown): string | null {
	if (value === false || value === null) return null;
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return /^(?:\d+(?:\.\d+)?(?:px|%)|auto)$/i.test(trimmed) ? trimmed : null;
}

function insertInlineImage(document: model.Document, writer: model.Writer, attrs: Record<string, unknown>): void {
	deleteSelectionContent(writer, document.selection);
	const rawPosition = document.selection.getFirstPosition();
	if (!rawPosition) return;
	const position = splitTextPositionIfNeeded(writer, rawPosition);
	if (!document.schema.checkChild(position.parent, IMAGE_INLINE)) return;
	const image = writer.createElement(IMAGE_INLINE, attrs);
	writer.insert(image, position);
	writer.setSelection(writer.createPositionAfter(image));
}

function insertBlockImage(document: model.Document, writer: model.Writer, attrs: Record<string, unknown>): void {
	deleteSelectionContent(writer, document.selection);
	const softBreakSplitPosition = splitSoftBreakParagraphAtSelection(document.selection, writer);
	if (softBreakSplitPosition && document.schema.checkChild(softBreakSplitPosition.parent, IMAGE_BLOCK)) {
		const image = writer.createElement(IMAGE_BLOCK, attrs);
		writer.insert(image, softBreakSplitPosition);
		const afterImage = writer.createPositionAfter(image);
		const next = afterImage.nodeAfter;
		const follow =
			next instanceof model.Element && next.name === 'paragraph' ? next : writer.createElement('paragraph');
		if (follow !== next) {
			writer.insert(follow, afterImage);
		}
		writer.setSelection(writer.createPositionAt(follow, 0));
		return;
	}
	const emptyBlock = findSelectedEmptyBlock(document.selection);
	if (emptyBlock?.parent && document.schema.checkChild(emptyBlock.parent, IMAGE_BLOCK)) {
		const image = writer.createElement(IMAGE_BLOCK, attrs);
		writer.insert(image, writer.createPositionBefore(emptyBlock));
		writer.remove(emptyBlock);
		const follow = writer.createElement('paragraph');
		writer.insert(follow, writer.createPositionAfter(image));
		writer.setSelection(writer.createPositionAt(follow, 0));
		return;
	}
	const position = findBlockInsertionPosition(document, document.selection, writer);
	if (!position || !document.schema.checkChild(position.parent, IMAGE_BLOCK)) return;
	const image = writer.createElement(IMAGE_BLOCK, attrs);
	writer.insert(image, position);
	const next = position.parent.getChild(position.offset + 1);
	const follow =
		next instanceof model.Element && next.name === 'paragraph' ? next : writer.createElement('paragraph');
	if (follow !== next) {
		writer.insert(follow, position.parent, position.offset + 1);
	}
	writer.setSelection(writer.createPositionAt(follow, 0));
}

function deleteSelectionContent(writer: model.Writer, selection: model.Selection): void {
	if (selection.isCollapsed) return;
	const collapseTo = selection.getFirstPosition();
	for (const range of [...selection.getRanges()]) writer.remove(range);
	if (collapseTo) writer.setSelection(collapseTo);
}

function findBlockInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer | null,
): model.Position | null {
	const first = selection.getFirstPosition();
	const root = document.getRoot('main');
	if (!first || !root) return null;
	const insertionParent = closestAncestorAllowing(document.schema, first, IMAGE_BLOCK) ?? root;
	if (first.parent === insertionParent) {
		return writer
			? writer.createPositionAt(insertionParent, Math.min(first.offset, insertionParent.maxOffset))
			: first;
	}
	const boundary = nearestChildOfAncestor(first, insertionParent);
	if (!boundary) return writer ? writer.createPositionAt(insertionParent, 'end') : null;
	if (shouldInsertBlockImageBeforeBoundary(document, first, boundary)) {
		return writer
			? writer.createPositionBefore(boundary)
			: model.Position.fromParentAndOffset(insertionParent, boundary.startOffset ?? 0);
	}
	if (!writer)
		return model.Position.fromParentAndOffset(insertionParent, (boundary.startOffset ?? 0) + boundary.offsetSize);
	return writer.createPositionAfter(boundary);
}

function shouldInsertBlockImageBeforeBoundary(
	document: model.Document,
	position: model.Position,
	boundary: model.Element,
): boolean {
	if (position.parent !== boundary) return false;
	if (!document.schema.isBlock(boundary)) return false;
	return position.offset < boundary.maxOffset;
}

function closestAncestorAllowing(
	schema: model.Schema,
	position: model.Position,
	childName: string,
): model.Element | model.DocumentFragment | null {
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (schema.checkChild(current, childName)) return current;
		current = current.parent ?? null;
	}
	return null;
}

function nearestChildOfAncestor(
	position: model.Position,
	ancestor: model.Element | model.DocumentFragment,
): model.Element | null {
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	let child: model.Element | null = current instanceof model.Element ? current : null;
	while (child && child.parent && child.parent !== ancestor) {
		child = child.parent instanceof model.Element ? child.parent : null;
	}
	return child?.parent === ancestor ? child : null;
}

function splitTextPositionIfNeeded(writer: model.Writer, position: model.Position): model.Position {
	const text = position.textNode;
	if (!text || !text.parent) return position;
	const parent = text.parent;
	const textStart = text.startOffset ?? 0;
	const offsetInText = Math.max(0, Math.min(text.data.length, position.offset - textStart));
	const before = text.data.slice(0, offsetInText);
	const after = text.data.slice(offsetInText);
	const attrs = Object.fromEntries(text.getAttributes());
	writer.remove(text);
	let offset = textStart;
	if (before) {
		writer.insertText(before, attrs, parent, offset);
		offset += before.length;
	}
	const splitPosition = writer.createPositionAt(parent, offset);
	if (after) writer.insertText(after, attrs, parent, offset);
	return splitPosition;
}

function findSelectedEmptyBlock(selection: model.Selection): model.Element | null {
	if (!selection.isCollapsed) return null;
	const position = selection.getFirstPosition();
	const parent = position?.parent;
	if (!(parent instanceof model.Element)) return null;
	if (!isReplaceableEmptyBlock(parent)) return null;
	return parent;
}

function isReplaceableEmptyBlock(element: model.Element): boolean {
	return (element.name === 'paragraph' || /^heading/.test(element.name)) && element.isEmpty;
}

function splitSoftBreakParagraphAtSelection(selection: model.Selection, writer: model.Writer): model.Position | null {
	const position = selection.getFirstPosition();
	if (!position) return null;
	const parent = position.parent;
	if (!(parent instanceof model.Element) || parent.name !== 'paragraph') return null;
	if (position.offset <= 0 || position.offset >= parent.maxOffset) return null;
	if (countDirectChildrenNamed(parent, 'hardBreak') < 2) return null;

	try {
		return writer.split(position).position;
	} catch {
		return null;
	}
}

function countDirectChildrenNamed(element: model.Element, name: string): number {
	let count = 0;
	for (const child of element.getChildren()) {
		if (child instanceof model.Element && child.name === name) count++;
	}
	return count;
}
