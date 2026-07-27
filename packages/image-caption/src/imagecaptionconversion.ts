// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	IMAGE_BLOCK,
	findLinkElementInFigure,
	readImageLinkHrefFromFigure,
	readImageSourceAttributes,
} from '@editor-clone/image';
import { LINK_HREF } from '@editor-clone/link';
import { IMAGE_CAPTION, IMAGE_CAPTION_EDITING_CLASS } from './constants.js';
import { getBlockImageFromCaptionElement } from './imagecaptionconversionhelpers.js';
import type { conversion } from '@editor-clone/engine';

function findImgViewElement(container: view.ViewElement): view.ViewElement | null {
	if (container.name === 'img') return container;
	for (const child of container.getChildren()) {
		if (child instanceof view.ViewElement) {
			if (child.name === 'img') return child;
			const nested = findImgViewElement(child);
			if (nested) return nested;
		}
	}
	return null;
}

function hasFigcaption(element: view.ViewElement): boolean {
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewElement && child.name === 'figcaption') return true;
	}
	return false;
}

function readCaptionResults(children: conversion.UpcastResult[]): conversion.UpcastElementResult[] {
	return children.filter(
		(child): child is conversion.UpcastElementResult => !('type' in child) && child.name === IMAGE_CAPTION,
	);
}

const OPTIONAL_IMAGE_WIDTH_ATTRIBUTE = 'width';
const OPTIONAL_IMAGE_STYLE_ATTRIBUTE = 'imageStyle';
const DEFAULT_STYLE_CLASS_TO_NAME: Readonly<Record<string, string>> = {
	'image-style-full': 'full',
	'image-style-side': 'side',
	'image-style-align-left': 'alignLeft',
	'image-style-align-center': 'alignCenter',
	'image-style-align-right': 'alignRight',
};

function normalizeClassList(value: unknown): string[] {
	return typeof value === 'string'
		? value
				.split(/\s+/)
				.map(token => token.trim())
				.filter(Boolean)
		: [];
}

function normalizeImageWidth(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (/^\d+(\.\d+)?%$/.test(trimmed)) return trimmed;
	if (/^\d+(\.\d+)?px$/.test(trimmed)) return trimmed;
	return null;
}

function readImageWidthFromViewElement(element: view.ViewElement): string | null {
	const widthAttr = element.getAttribute('width');
	if (typeof widthAttr === 'string') {
		const normalized = normalizeImageWidth(widthAttr.trim());
		if (normalized) return normalized;
	}
	const style = element.getAttribute('style');
	if (typeof style !== 'string') return null;
	const match = style.match(/(?:^|;)\s*width\s*:\s*([^;]+)/i);
	if (!match?.[1]) return null;
	return normalizeImageWidth(match[1].trim());
}

function readStyleNameFromFigure(figure: view.ViewElement, editor: Editor): string | null {
	const raw = editor.config.get('image.styles');
	if (Array.isArray(raw)) {
		const classes = new Set(normalizeClassList(figure.getAttribute('class')));
		for (const item of raw) {
			if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
			const record = item as { name?: unknown; className?: unknown; class?: unknown };
			const className =
				typeof record.className === 'string'
					? record.className.trim()
					: typeof record.class === 'string'
						? record.class.trim()
						: '';
			const name = typeof record.name === 'string' ? record.name.trim() : '';
			if (className && name && classes.has(className)) return name;
		}
	}
	const classes = normalizeClassList(figure.getAttribute('class'));
	for (const className of classes) {
		const name = DEFAULT_STYLE_CLASS_TO_NAME[className];
		if (name) return name;
	}
	return null;
}

function readOptionalCaptionedImageAttributes(
	editor: Editor,
	figure: view.ViewElement,
	img: view.ViewElement,
	attrs: Record<string, unknown>,
): Record<string, unknown> {
	const schema = editor.model.schema;
	if (schema.checkAttribute(IMAGE_BLOCK, OPTIONAL_IMAGE_WIDTH_ATTRIBUTE)) {
		const width = readImageWidthFromViewElement(img);
		if (width) attrs[OPTIONAL_IMAGE_WIDTH_ATTRIBUTE] = width;
	}
	if (schema.checkAttribute(IMAGE_BLOCK, OPTIONAL_IMAGE_STYLE_ATTRIBUTE)) {
		const styleName = readStyleNameFromFigure(figure, editor);
		if (styleName) attrs[OPTIONAL_IMAGE_STYLE_ATTRIBUTE] = styleName;
	}
	if (schema.checkAttribute(IMAGE_BLOCK, LINK_HREF)) {
		const linkHref = readImageLinkHrefFromFigure(figure);
		if (linkHref) attrs[LINK_HREF] = linkHref;
	}
	return attrs;
}

export function registerImageCaptionUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		'figcaption',
		({ element, consumable, children }) => {
			const parent = element.parent;
			if (!(parent instanceof view.ViewElement) || parent.name !== 'figure') return null;
			if (!consumable.test(element, 'name')) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: IMAGE_CAPTION,
				children: normalizeCaptionChildren(flattenInlineParagraphWrappers(children), editor.model.schema),
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'figure',
		({ element, consumable, children }) => {
			if (!hasFigcaption(element)) return null;
			const img = findImgViewElement(element);
			if (!img) return null;
			const attrs = readImageSourceAttributes(img);
			if (!attrs) return null;
			const imageAttrs = readOptionalCaptionedImageAttributes(editor, element, img, attrs);
			if (!consumable.consume(element, 'name')) return null;
			consumable.consume(img, 'name');
			const link = findLinkElementInFigure(element);
			if (link) consumable.consume(link, 'name');
			const captionResults = readCaptionResults(children);
			return {
				name: IMAGE_BLOCK,
				attributes: imageAttrs,
				children: captionResults.length > 0 ? captionResults : undefined,
			};
		},
		priorities.highest,
	);
}

function normalizeCaptionChildren(
	children: conversion.UpcastResult[],
	schema: model.Schema,
): conversion.UpcastResult[] {
	const normalized: conversion.UpcastResult[] = [];
	for (const child of children) {
		if ('type' in child || schema.checkChild(new model.Element(IMAGE_CAPTION), child.name)) {
			normalized.push(child);
			continue;
		}

		const text = plainTextFromUpcastResult(child);
		if (!text) continue;
		const previous = normalized[normalized.length - 1];
		if (previous && 'type' in previous && previous.type === 'text') {
			previous.data += ` ${text}`;
		} else {
			normalized.push({ type: 'text', data: text });
		}
	}
	return normalized;
}

function plainTextFromUpcastResult(result: conversion.UpcastElementResult): string {
	const alt = result.attributes?.alt;
	if (typeof alt === 'string' && alt.trim()) return alt.trim();
	return (result.children ?? [])
		.map(child => ('type' in child ? child.data : plainTextFromUpcastResult(child)))
		.join(' ')
		.replace(/\s+/g, ' ')
		.trim();
}

export function registerImageBlockCaptionChildrenDowncast(
	dispatcher: import('@editor-clone/engine').conversion.DowncastDispatcher,
): void {
	dispatcher.onInsert(
		IMAGE_BLOCK,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_BLOCK) return;
			const figure = api.mapper.toViewElement(data.item);
			if (!figure) return;
			api.convertChildren(data.item, figure);
		},
		priorities.normal,
	);
}

export function registerImageCaptionDowncast(
	dispatcher: import('@editor-clone/engine').conversion.DowncastDispatcher,
	editing: boolean,
): void {
	registerImageBlockCaptionChildrenDowncast(dispatcher);

	dispatcher.onInsert(
		IMAGE_CAPTION,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_CAPTION) return;
			if (!api.consumable.consume(data.item, 'name')) return;

			const caption = editing
				? api.writer.createEditableElement('figcaption', {
						class: IMAGE_CAPTION_EDITING_CLASS,
						style: 'display:block;line-height:1.4;margin-top:.35em',
						'aria-label': 'Image caption',
					})
				: api.writer.createContainerElement('figcaption');

			api.mapper.bindElements(data.item, caption);
			api.convertChildren(data.item, caption);

			const image = getBlockImageFromCaptionElement(data.item);
			const figure = image ? api.mapper.toViewElement(image) : null;
			if (figure) api.writer.append(figure, caption);
		},
		priorities.high,
	);
}
