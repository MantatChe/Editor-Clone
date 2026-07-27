// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { createWidgetSelectionHandle, toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import {
	IMAGE_ALT,
	IMAGE_ATTRIBUTES,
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
	type ImageModelName,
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
import { readImageSourcePolicy, type ImageSourcePolicy } from './imagesourcepolicy.js';

export interface ImageConversionOptions {
	readonly blockElementName?: string;
}

type ImageAttributeConsumable = {
	consume(item: view.ViewElement, type: string): boolean;
};

const DEFAULT_BLOCK_ELEMENT_NAME = 'figure';
const CUSTOM_IMAGE_CLASS_ATTRIBUTE = 'class';
const UNSAFE_BLOCK_ELEMENT_NAMES = new Set(['img', 'script', 'style', 'iframe', 'object', 'embed', 'input']);
const DEFAULT_IMAGE_EDITING_STYLE = 'max-width:100%;height:auto;vertical-align:middle';
const FIGURE_RESIZE_WIDTH_ATTRIBUTE = 'width';
const FIGURE_RESIZE_WIDTH_RE = /(?:^|;)\s*width\s*:\s*([^;]+)/i;
const FIGURE_RESIZE_WIDTH_VALUE_RE = /^(\d+(?:\.\d+)?)(px|%)$/i;
const CLIPBOARD_UPLOAD_ID_ATTRIBUTE = 'data-editor-clone-upload-id';
const CLIPBOARD_UPLOAD_STATUS_ATTRIBUTE = 'data-editor-clone-upload-status';
const CLIPBOARD_UPLOAD_PROGRESS_ATTRIBUTE = 'data-editor-clone-upload-progress';
const CLIPBOARD_UPLOAD_ERROR_ATTRIBUTE = 'data-editor-clone-upload-error';
const EMPTY_IMAGE_EDITING_STYLE = [
	'display:inline-block',
	'min-width:24px',
	'min-height:24px',
	'max-width:100%',
	'height:auto',
	'vertical-align:middle',
	'background:#f2f4f7',
	'border:1px dashed #aeb7c2',
	'box-sizing:border-box',
].join(';');

export function readImageBlockElementName(editor: import('@editor-clone/core').Editor): string {
	return normalizeBlockElementName(editor.config.get('image.block.elementName'));
}

export function registerImageUpcast(
	editor: import('@editor-clone/core').Editor,
	options: ImageConversionOptions = {},
): void {
	const blockElementName = normalizeBlockElementName(options.blockElementName);
	const sourcePolicy = readImageSourcePolicy(editor);
	for (const elementName of new Set([DEFAULT_BLOCK_ELEMENT_NAME, blockElementName])) {
		editor.conversion.upcast.onElement(
			elementName,
			({ element, consumable, children }) => {
				const img = findFirstViewElement(element, 'img');
				const childAttrs = readConvertedImageChildAttributes(children);
				let attrs = mergeImageAttributes(
					childAttrs,
					img ? readImageAttributes(editor, IMAGE_BLOCK, img, sourcePolicy, consumable) : null,
				);
				if (!attrs) return null;
				const figureResizeWidth = readAllowedFigureResizeWidth(editor, element);
				if (figureResizeWidth) attrs = { ...attrs, [FIGURE_RESIZE_WIDTH_ATTRIBUTE]: figureResizeWidth };
				if (!consumable.consume(element, 'name')) return null;
				if (img) consumable.consume(img, 'name');
				return { name: IMAGE_BLOCK, attributes: attrs };
			},
			priorities.high,
		);
	}

	editor.conversion.upcast.onElement(
		'img',
		({ element, consumable }) => {
			const modelName = isDisplayBlockImage(element) ? IMAGE_BLOCK : IMAGE_INLINE;
			const attrs = readImageAttributes(editor, modelName, element, sourcePolicy, consumable);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			return { name: modelName, attributes: attrs };
		},
		priorities.high,
	);
}

function isDisplayBlockImage(element: view.ViewElement): boolean {
	const style = element.getAttribute('style') ?? '';
	return /(?:^|;)\s*display\s*:\s*block\s*(?:;|$)/i.test(style);
}

function readAllowedFigureResizeWidth(
	editor: import('@editor-clone/core').Editor,
	figure: view.ViewElement,
): string | null {
	if (!editor.model.schema.checkAttribute(IMAGE_BLOCK, FIGURE_RESIZE_WIDTH_ATTRIBUTE)) return null;
	const style = figure.getAttribute('style');
	if (typeof style !== 'string') return null;
	const match = FIGURE_RESIZE_WIDTH_RE.exec(style);
	if (!match?.[1]) return null;
	const value = match[1].trim();
	const normalized = FIGURE_RESIZE_WIDTH_VALUE_RE.exec(value);
	if (!normalized) return null;
	return `${normalized[1]}${normalized[2]!.toLowerCase()}`;
}

export function registerImageDowncast(
	dispatcher: conversion.DowncastDispatcher,
	editing: boolean,
	options: ImageConversionOptions = {},
): void {
	const blockElementName = normalizeBlockElementName(options.blockElementName);
	dispatcher.onInsert(
		IMAGE_BLOCK,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_BLOCK) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const figure = api.writer.createContainerElement(blockElementName, blockFigureAttributes(editing));
			const img = api.writer.createEmptyElement('img');
			writeImageAttributes(api.writer, img, data.item, editing);
			api.writer.append(figure, img);
			if (editing) {
				api.writer.append(figure, createWidgetSelectionHandle(api.writer, 'Select image'));
				toWidget(api.writer, figure, {
					label: imageLabel(data.item),
					className: 'editor-image-widget',
					inline: false,
				});
				writeUploadAttributes(api.writer, figure, data.item);
			}
			api.mapper.bindElements(data.item, figure);
		},
		priorities.high,
	);

	dispatcher.onInsert(
		IMAGE_INLINE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_INLINE) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			if (!editing) {
				const img = api.writer.createEmptyElement('img');
				writeImageAttributes(api.writer, img, data.item, editing);
				api.mapper.bindElements(data.item, img);
				return;
			}
			const wrapper = api.writer.createContainerElement('span', inlineWrapperAttributes());
			const img = api.writer.createEmptyElement('img');
			writeImageAttributes(api.writer, img, data.item, editing);
			api.writer.append(wrapper, img);
			api.writer.append(wrapper, createWidgetSelectionHandle(api.writer, 'Select inline image'));
			toWidget(api.writer, wrapper, {
				label: imageLabel(data.item),
				className: 'editor-image-inline-widget',
				inline: true,
			});
			writeUploadAttributes(api.writer, wrapper, data.item);
			api.mapper.bindElements(data.item, wrapper);
		},
		priorities.high,
	);

	for (const key of IMAGE_ATTRIBUTES) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (!(data.item instanceof model.Element) || !isImageModelName(data.item.name)) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				const img = viewElement.name === 'img' ? viewElement : findFirstViewElement(viewElement, 'img');
				if (
					(key === IMAGE_SRC ||
						key === IMAGE_ALT ||
						key === IMAGE_SRCSET ||
						key === IMAGE_SIZES ||
						key === IMAGE_LOADING ||
						key === IMAGE_LONGDESC ||
						key === IMAGE_WIDTH_ATTRIBUTE ||
						key === IMAGE_HEIGHT_ATTRIBUTE) &&
					img
				) {
					writeImageAttributes(api.writer, img, data.item, editing);
				}
				if (editing) writeUploadAttributes(api.writer, viewElement, data.item);
			},
			priorities.high,
		);
	}

	dispatcher.onAttribute(
		CUSTOM_IMAGE_CLASS_ATTRIBUTE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || !isImageModelName(data.item.name)) return;
			if (!api.consumable.consume(data.item, `attribute:${CUSTOM_IMAGE_CLASS_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			const img = viewElement.name === 'img' ? viewElement : findFirstViewElement(viewElement, 'img');
			if (img) writeCustomImageClass(api.writer, img, data.item);
		},
		priorities.high,
	);
}

function writeUploadAttributes(writer: view.DowncastWriter, element: view.ViewElement, item: model.Element): void {
	const status = normalizeUploadStatus(item.getAttribute(IMAGE_UPLOAD_STATUS));
	const progress = normalizeUploadProgress(item.getAttribute(IMAGE_UPLOAD_PROGRESS));
	const error = normalizeAltText(item.getAttribute(IMAGE_UPLOAD_ERROR));
	if (status) writer.setAttribute(element, 'data-editor-clone-upload-status', status);
	else writer.removeAttribute(element, 'data-editor-clone-upload-status');
	if (status === 'uploading') writer.setAttribute(element, 'aria-busy', 'true');
	else writer.removeAttribute(element, 'aria-busy');
	if (progress !== null) writer.setAttribute(element, 'data-editor-clone-upload-progress', String(progress));
	else writer.removeAttribute(element, 'data-editor-clone-upload-progress');
	if (error) writer.setAttribute(element, 'data-editor-clone-upload-error', error);
	else writer.removeAttribute(element, 'data-editor-clone-upload-error');
}

function normalizeUploadStatus(value: unknown): string | null {
	return value === 'uploading' || value === 'complete' || value === 'error' || value === 'aborted' ? value : null;
}

function normalizeUploadProgress(value: unknown): number | null {
	const numeric = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
	if (!Number.isFinite(numeric)) return null;
	return Math.max(0, Math.min(100, Math.round(numeric)));
}

function normalizeClipboardUploadId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const id = value.trim();
	if (!id || id.length > 256) return null;
	return /^[A-Za-z0-9._:-]+$/.test(id) ? id : null;
}

/** Reads safe source and intrinsic dimension attributes from an image view element. */
export function readImageSourceAttributes(
	img: view.ViewElement,
	sourcePolicy?: ImageSourcePolicy | null,
	consumable?: ImageAttributeConsumable | null,
): Record<string, unknown> | null {
	const attrs: Record<string, unknown> = {};

	const rawSrc = readConsumableImageAttribute(img, 'src', consumable);
	if (rawSrc !== undefined) {
		const src = normalizeImageSourceWithPolicy(rawSrc, sourcePolicy);
		if (!src) return null;
		attrs[IMAGE_SRC] = src;
	}

	const alt = normalizeAltText(readConsumableImageAttribute(img, 'alt', consumable));
	if (alt) attrs[IMAGE_ALT] = alt;
	const srcset = normalizeImageSrcset(readConsumableImageAttribute(img, 'srcset', consumable), sourcePolicy);
	if (srcset) attrs[IMAGE_SRCSET] = srcset;
	const sizes = normalizeImageSizes(readConsumableImageAttribute(img, 'sizes', consumable));
	if (sizes) attrs[IMAGE_SIZES] = sizes;
	const loading = normalizeImageLoading(readConsumableImageAttribute(img, 'loading', consumable));
	if (loading) attrs[IMAGE_LOADING] = loading;
	const longdesc = normalizeImageLongdesc(readConsumableImageAttribute(img, 'longdesc', consumable));
	if (longdesc) attrs[IMAGE_LONGDESC] = longdesc;
	const widthAttribute = normalizeImageDimensionAttribute(readConsumableImageAttribute(img, 'width', consumable));
	if (widthAttribute) attrs[IMAGE_WIDTH_ATTRIBUTE] = widthAttribute;
	const heightAttribute = normalizeImageDimensionAttribute(readConsumableImageAttribute(img, 'height', consumable));
	if (heightAttribute) attrs[IMAGE_HEIGHT_ATTRIBUTE] = heightAttribute;
	const uploadAttrs = readClipboardUploadAttributes(img, consumable);
	if (uploadAttrs) Object.assign(attrs, uploadAttrs);
	return attrs;
}

function readConsumableImageAttribute(
	img: view.ViewElement,
	name: string,
	consumable?: ImageAttributeConsumable | null,
): string | undefined {
	const value = img.getAttribute(name);
	if (value === undefined) return undefined;
	if (consumable && !consumable.consume(img, `attribute:${name}`)) return undefined;
	return value;
}

function readImageAttributes(
	editor: import('@editor-clone/core').Editor,
	modelName: ImageModelName,
	img: view.ViewElement,
	sourcePolicy?: ImageSourcePolicy | null,
	consumable?: ImageAttributeConsumable | null,
): Record<string, unknown> | null {
	const attrs = readImageSourceAttributes(img, sourcePolicy, consumable);
	if (!attrs) return null;
	if (editor.model.schema.checkAttribute(modelName, CUSTOM_IMAGE_CLASS_ATTRIBUTE)) {
		const className = normalizeCustomImageClass(
			readConsumableImageAttribute(img, CUSTOM_IMAGE_CLASS_ATTRIBUTE, consumable),
		);
		if (className) attrs[CUSTOM_IMAGE_CLASS_ATTRIBUTE] = className;
	}
	return attrs;
}

function readClipboardUploadAttributes(
	img: view.ViewElement,
	consumable?: ImageAttributeConsumable | null,
): Record<string, unknown> | null {
	const uploadId = normalizeClipboardUploadId(
		readConsumableImageAttribute(img, CLIPBOARD_UPLOAD_ID_ATTRIBUTE, consumable),
	);
	if (!uploadId) return null;

	const attrs: Record<string, unknown> = { [IMAGE_UPLOAD_ID]: uploadId };
	const status = normalizeUploadStatus(
		readConsumableImageAttribute(img, CLIPBOARD_UPLOAD_STATUS_ATTRIBUTE, consumable),
	);
	if (status) attrs[IMAGE_UPLOAD_STATUS] = status;
	const progress = normalizeUploadProgress(
		readConsumableImageAttribute(img, CLIPBOARD_UPLOAD_PROGRESS_ATTRIBUTE, consumable),
	);
	if (progress !== null) attrs[IMAGE_UPLOAD_PROGRESS] = progress;
	const error = normalizeAltText(readConsumableImageAttribute(img, CLIPBOARD_UPLOAD_ERROR_ATTRIBUTE, consumable));
	if (error) attrs[IMAGE_UPLOAD_ERROR] = error;
	return attrs;
}

function writeImageAttributes(
	writer: view.DowncastWriter,
	img: view.ViewElement,
	item: model.Element,
	editing: boolean,
): void {
	const src = normalizeImageSource(item.getAttribute(IMAGE_SRC));
	if (src) writer.setAttribute(img, 'src', src);
	else writer.removeAttribute(img, 'src');
	const alt = normalizeAltText(item.getAttribute(IMAGE_ALT));
	if (alt) writer.setAttribute(img, 'alt', alt);
	else writer.removeAttribute(img, 'alt');
	const srcset = normalizeImageSrcset(item.getAttribute(IMAGE_SRCSET));
	if (srcset) writer.setAttribute(img, 'srcset', srcset);
	else writer.removeAttribute(img, 'srcset');
	const sizes = normalizeImageSizes(item.getAttribute(IMAGE_SIZES));
	if (sizes) writer.setAttribute(img, 'sizes', sizes);
	else writer.removeAttribute(img, 'sizes');
	const longdesc = normalizeImageLongdesc(item.getAttribute(IMAGE_LONGDESC));
	if (longdesc) writer.setAttribute(img, 'longdesc', longdesc);
	else writer.removeAttribute(img, 'longdesc');
	const widthAttribute = normalizeImageDimensionAttribute(item.getAttribute(IMAGE_WIDTH_ATTRIBUTE));
	if (widthAttribute) writer.setAttribute(img, 'width', widthAttribute);
	else writer.removeAttribute(img, 'width');
	const heightAttribute = normalizeImageDimensionAttribute(item.getAttribute(IMAGE_HEIGHT_ATTRIBUTE));
	if (heightAttribute) writer.setAttribute(img, 'height', heightAttribute);
	else writer.removeAttribute(img, 'height');
	const loading = normalizeImageLoading(item.getAttribute(IMAGE_LOADING));
	if (loading) writer.setAttribute(img, 'loading', loading);
	else if (!editing && widthAttribute && heightAttribute) writer.setAttribute(img, 'loading', 'lazy');
	else writer.removeAttribute(img, 'loading');
	writeCustomImageClass(writer, img, item);
	if (img.getAttribute('alt') === undefined) writer.setAttribute(img, 'alt', '');
	if (editing) {
		if (!src) {
			writer.setAttribute(img, 'data-editor-clone-empty-image', 'true');
			writer.setAttribute(img, 'style', EMPTY_IMAGE_EDITING_STYLE);
		} else {
			writer.removeAttribute(img, 'data-editor-clone-empty-image');
			const currentStyle = img.getAttribute('style');
			if (currentStyle === undefined || currentStyle === EMPTY_IMAGE_EDITING_STYLE) {
				writer.setAttribute(img, 'style', DEFAULT_IMAGE_EDITING_STYLE);
			}
		}
	}
}

function blockFigureAttributes(editing: boolean): Record<string, string> {
	if (!editing) return { class: 'image' };
	return {
		class: 'image editor-image',
		style: [
			'display:inline-block',
			'position:relative',
			'margin:.5em 0',
			'padding:2px',
			'max-width:100%',
			'line-height:0',
			'outline:1px solid transparent',
			'box-sizing:border-box',
		].join(';'),
	};
}

function inlineWrapperAttributes(): Record<string, string> {
	return {
		class: 'editor-image-inline',
		style: 'display:inline-flex;position:relative;line-height:0;vertical-align:middle;max-width:100%;box-sizing:border-box',
	};
}

function imageLabel(item: model.Element): string {
	const alt = normalizeAltText(item.getAttribute(IMAGE_ALT));
	return alt ? `Image: ${alt}` : 'Image widget';
}

function isImageModelName(name: string): name is ImageModelName {
	return name === IMAGE_BLOCK || name === IMAGE_INLINE;
}

function readConvertedImageChildAttributes(children: readonly unknown[]): Record<string, unknown> | null {
	for (const child of children) {
		if (!child || typeof child !== 'object') continue;
		const result = child as { readonly name?: unknown; readonly attributes?: unknown };
		if (result.name !== IMAGE_BLOCK && result.name !== IMAGE_INLINE) continue;
		if (!result.attributes || typeof result.attributes !== 'object' || Array.isArray(result.attributes)) return {};
		return result.attributes as Record<string, unknown>;
	}
	return null;
}

function mergeImageAttributes(
	base: Record<string, unknown> | null,
	override: Record<string, unknown> | null,
): Record<string, unknown> | null {
	if (!base && !override) return null;
	return { ...(base ?? {}), ...(override ?? {}) };
}

function writeCustomImageClass(writer: view.DowncastWriter, img: view.ViewElement, item: model.Element): void {
	const className = normalizeCustomImageClass(item.getAttribute(CUSTOM_IMAGE_CLASS_ATTRIBUTE));
	if (className) writer.setAttribute(img, CUSTOM_IMAGE_CLASS_ATTRIBUTE, className);
	else writer.removeAttribute(img, CUSTOM_IMAGE_CLASS_ATTRIBUTE);
}

function normalizeCustomImageClass(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const classes = value
		.trim()
		.split(/\s+/)
		.filter(token => /^[A-Za-z0-9_-][A-Za-z0-9_:-]*$/u.test(token));
	if (classes.length === 0) return null;
	return [...new Set(classes)].join(' ');
}

function findFirstViewElement(parent: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of parent.getChildren()) {
		if (child instanceof view.ViewElement) {
			if (child.name === name) return child;
			const nested = findFirstViewElement(child, name);
			if (nested) return nested;
		}
	}
	return null;
}

function normalizeBlockElementName(value: unknown): string {
	if (typeof value !== 'string') return DEFAULT_BLOCK_ELEMENT_NAME;
	const normalized = value.trim().toLowerCase();
	if (!/^[a-z][a-z0-9-]*$/u.test(normalized)) return DEFAULT_BLOCK_ELEMENT_NAME;
	if (UNSAFE_BLOCK_ELEMENT_NAMES.has(normalized)) return DEFAULT_BLOCK_ELEMENT_NAME;
	return normalized;
}
