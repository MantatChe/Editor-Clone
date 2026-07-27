// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { IMAGE_BLOCK, IMAGE_INLINE, readImageSourceAttributes, type ImageModelName } from '@editor-clone/image';
import { IMAGE_WIDTH, normalizeImageWidth } from '@editor-clone/image-resize';
import { priorities } from '@editor-clone/utils';
import { IMAGE_STYLE } from './constants.js';
import {
	getManagedStyleClassNames,
	readImageStyleNamesFromClass,
	readImageStyleDefinitions,
	readImageStyleNames,
	readImageStyleNamesFromFigureClass,
	type ImageStyleDefinition,
} from './imagestyleconfig.js';
import { replaceClasses } from './imagestyleutils.js';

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

function hasFigcaption(element: view.ViewElement): boolean {
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewElement && child.name === 'figcaption') return true;
	}
	return false;
}

function readBlockImageAttributes(
	figure: view.ViewElement,
	definitions: readonly ImageStyleDefinition[],
): Record<string, unknown> | null {
	const img = findImgViewElement(figure);
	const attrs = img ? readImageSourceAttributes(img) : null;
	if (!attrs) return null;
	const width = img ? readImageWidthFromViewElement(img) : null;
	if (width) attrs[IMAGE_WIDTH] = width;
	const styleNames = readImageStyleNamesFromFigureClass(figure.getAttribute('class'), definitions);
	if (styleNames) attrs[IMAGE_STYLE] = styleNames;
	return attrs;
}

function readInlineImageAttributes(
	img: view.ViewElement,
	definitions: readonly ImageStyleDefinition[],
): Record<string, unknown> | null {
	if (isDisplayBlockImage(img)) return null;
	const attrs = readImageSourceAttributes(img);
	if (!attrs) return null;
	const styleNames =
		readImageStyleNamesFromClass(img.getAttribute('class'), definitions, IMAGE_INLINE) ||
		readImageStyleNamesFromFloatStyle(img.getAttribute('style'), definitions);
	if (!styleNames) return null;
	attrs[IMAGE_STYLE] = styleNames;
	return attrs;
}

function readImageStyleNamesFromFloatStyle(
	styleValue: unknown,
	definitions: readonly ImageStyleDefinition[],
): string {
	if (typeof styleValue !== 'string') return '';
	const match = /(?:^|;)\s*float\s*:\s*(left|right)\s*(?:;|$)/i.exec(styleValue);
	if (!match?.[1]) return '';
	const direction = match[1].toLowerCase();
	const definition = definitions.find(
		candidate =>
			candidate.modelElements.includes(IMAGE_INLINE) &&
			(new RegExp(`(?:^|[-_])(?:align|float)[-_]?${direction}(?:$|[-_])`, 'i').test(candidate.name) ||
				new RegExp(`(?:^|[-_])(?:align|float)[-_]?${direction}(?:$|[-_])`, 'i').test(candidate.className)),
	);
	return definition?.name ?? '';
}

/** Upcasts block figure classes and width before ImageResize when both are loaded. */
export function registerImageStyleUpcast(editor: Editor): void {
	const definitions = readImageStyleDefinitions(editor);

	editor.conversion.upcast.onElement(
		'figure',
		({ element, consumable }) => {
			if (hasFigcaption(element)) return null;
			const attrs = readBlockImageAttributes(element, definitions);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			const img = findImgViewElement(element);
			if (img) consumable.consume(img, 'name');
			return { name: IMAGE_BLOCK, attributes: attrs };
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'img',
		({ element, consumable }) => {
			const attrs = readInlineImageAttributes(element, definitions);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			return { name: IMAGE_INLINE, attributes: attrs };
		},
		priorities.highest,
	);
}

export function registerImageStyleDowncast(
	dataDispatcher: conversion.DowncastDispatcher,
	editingDispatcher: conversion.DowncastDispatcher,
	definitions: readonly ImageStyleDefinition[],
): void {
	registerStyleDowncast(dataDispatcher, definitions);
	registerStyleDowncast(editingDispatcher, definitions);
}

function registerStyleDowncast(
	dispatcher: conversion.DowncastDispatcher,
	definitions: readonly ImageStyleDefinition[],
): void {
	const managedClasses = getManagedStyleClassNames(definitions);

	dispatcher.onInsert(
		IMAGE_BLOCK,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_BLOCK) return;
			applyImageStyleToImage(api, data.item, data.item.getAttribute(IMAGE_STYLE), definitions, managedClasses);
		},
		priorities.normal,
	);

	dispatcher.onInsert(
		IMAGE_INLINE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_INLINE) return;
			applyImageStyleToImage(api, data.item, data.item.getAttribute(IMAGE_STYLE), definitions, managedClasses);
		},
		priorities.normal,
	);

	dispatcher.onAttribute(
		IMAGE_STYLE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || !isImageModelName(data.item.name)) return;
			if (!api.consumable.consume(data.item, `attribute:${IMAGE_STYLE}`)) return;
			applyImageStyleToImage(api, data.item, data.newValue, definitions, managedClasses);
		},
		priorities.high,
	);
}

function applyImageStyleToImage(
	api: conversion.DowncastConversionApi,
	item: model.Element,
	styleValue: unknown,
	definitions: readonly ImageStyleDefinition[],
	managedClasses: readonly string[],
): void {
	const viewElement = api.mapper.toViewElement(item);
	if (!viewElement) return;
	const target = item.name === IMAGE_INLINE ? findImgViewElement(viewElement) : viewElement;
	if (!target) return;
	const modelDefinitions = definitions.filter(definition => definition.modelElements.includes(item.name as ImageModelName));
	const modelManagedClasses = managedClasses.filter(className =>
		modelDefinitions.some(definition => definition.className === className),
	);
	const nextClasses = readImageStyleNames(styleValue, modelDefinitions)
		.map(name => definitions.find(entry => entry.name === name)?.className ?? '')
		.filter(Boolean);
	const merged = replaceClasses(target.getAttribute('class'), modelManagedClasses, nextClasses);
	if (merged) api.writer.setAttribute(target, 'class', merged);
	else api.writer.removeAttribute(target, 'class');
}

function isImageModelName(name: string): name is ImageModelName {
	return name === IMAGE_BLOCK || name === IMAGE_INLINE;
}

function isDisplayBlockImage(element: view.ViewElement): boolean {
	const style = element.getAttribute('style') ?? '';
	return /(?:^|;)\s*display\s*:\s*block\s*(?:;|$)/i.test(style);
}
