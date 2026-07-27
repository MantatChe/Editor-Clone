// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { IMAGE_BLOCK, IMAGE_INLINE } from '@editor-clone/image';
import { priorities } from '@editor-clone/utils';
import { IMAGE_HEIGHT, IMAGE_WIDTH } from './constants.js';
import { findImgViewElement } from './imageresizeutils.js';
import { mergeStyle, normalizeImageHeight, normalizeImageWidth } from './imageresizestyle.js';

const { setMergedStyleAttribute } = view;

export function registerImageWidthDowncast(
	dataDispatcher: conversion.DowncastDispatcher,
	editingDispatcher: conversion.DowncastDispatcher,
): void {
	registerResizeDimensionsDowncast(dataDispatcher, false);
	registerResizeDimensionsDowncast(editingDispatcher, true);
}

function registerResizeDimensionsDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	for (const modelName of [IMAGE_BLOCK, IMAGE_INLINE] as const) {
		dispatcher.onInsert(
			modelName,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== modelName) return;
				writeModelResizeDimensionsToImgView(api, data.item, editing);
			},
			priorities.normal,
		);

		for (const key of [IMAGE_WIDTH, IMAGE_HEIGHT]) {
			dispatcher.onAttribute(
				key,
				(_info, data, api) => {
					if (!(data.item instanceof model.Element) || data.item.name !== modelName) return;
					if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
					writeModelResizeDimensionsToImgView(api, data.item, editing);
				},
				priorities.high,
			);
		}
	}
}

function writeModelResizeDimensionsToImgView(
	api: conversion.DowncastConversionApi,
	item: model.Element,
	editing: boolean,
): void {
	const viewWidget = api.mapper.toViewElement(item) ?? null;
	const img = findImgViewElement(viewWidget);
	if (!img) return;
	const normalizedWidth = normalizeImageWidth(item.getAttribute(IMAGE_WIDTH));
	const normalizedHeight = normalizeImageHeight(item.getAttribute(IMAGE_HEIGHT));
	if (!normalizedWidth && !normalizedHeight) {
		setMergedStyleAttribute(api.writer, img, mergeStyle(img.getAttribute('style'), { width: null, height: null }));
		return;
	}
	const styleUpdates: Record<string, string | null | undefined> = {
		width: normalizedWidth,
		height: normalizedHeight,
	};
	if (editing) {
		styleUpdates['max-width'] = '100%';
		styleUpdates.height = normalizedHeight ?? 'auto';
	}
	setMergedStyleAttribute(api.writer, img, mergeStyle(img.getAttribute('style'), styleUpdates));
}

export function applyPreviewWidth(
	writer: view.ViewWriter,
	img: view.ViewElement,
	widthCss: string,
	heightCss?: string | null,
): void {
	setMergedStyleAttribute(
		writer,
		img,
		mergeStyle(img.getAttribute('style'), {
			width: widthCss,
			'max-width': '100%',
			height: heightCss ?? 'auto',
		}),
	);
}

export function clearPreviewWidth(
	writer: view.ViewWriter,
	img: view.ViewElement,
	modelWidth: string | null,
	modelHeight?: string | null,
): void {
	setMergedStyleAttribute(
		writer,
		img,
		mergeStyle(img.getAttribute('style'), {
			width: modelWidth ?? null,
			'max-width': '100%',
			height: modelHeight ?? 'auto',
		}),
	);
}
