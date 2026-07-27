// SPDX-License-Identifier: MIT

import { model, type conversion } from '@editor-clone/engine';
import { MEDIA_EMBED_MODEL } from '../constants.js';
import { MEDIA_EMBED_STYLE } from './constants.js';
import {
	getManagedMediaEmbedStyleClassNames,
	getMediaEmbedStyleDefinitionByName,
	readMediaEmbedStyleNameFromClass,
	type MediaEmbedStyleDefinition,
} from './mediaembedstyleconfig.js';
import { replaceClasses } from './mediaembedstyleutils.js';

export function readMediaEmbedStyleAttributeFromClass(
	classString: unknown,
	definitions: readonly MediaEmbedStyleDefinition[],
): Record<string, unknown> {
	const styleName = readMediaEmbedStyleNameFromClass(classString, definitions);
	return styleName ? { [MEDIA_EMBED_STYLE]: styleName } : {};
}

export function registerMediaEmbedStyleDowncast(
	dataDispatcher: conversion.DowncastDispatcher,
	editingDispatcher: conversion.DowncastDispatcher,
	definitions: readonly MediaEmbedStyleDefinition[],
): void {
	registerStyleDowncast(dataDispatcher, definitions);
	registerStyleDowncast(editingDispatcher, definitions);
}

function registerStyleDowncast(
	dispatcher: conversion.DowncastDispatcher,
	definitions: readonly MediaEmbedStyleDefinition[],
): void {
	const managedClasses = getManagedMediaEmbedStyleClassNames(definitions);

	dispatcher.onInsert(MEDIA_EMBED_MODEL, (_info, data, api) => {
		if (!(data.item instanceof model.Element) || data.item.name !== MEDIA_EMBED_MODEL) return;
		applyMediaEmbedStyleToWrapper(
			api,
			data.item,
			data.item.getAttribute(MEDIA_EMBED_STYLE),
			definitions,
			managedClasses,
		);
	});

	dispatcher.onAttribute(
		MEDIA_EMBED_STYLE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== MEDIA_EMBED_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${MEDIA_EMBED_STYLE}`)) return;
			applyMediaEmbedStyleToWrapper(api, data.item, data.newValue, definitions, managedClasses);
		},
		'high',
	);
}

function applyMediaEmbedStyleToWrapper(
	api: conversion.DowncastConversionApi,
	item: model.Element,
	styleValue: unknown,
	definitions: readonly MediaEmbedStyleDefinition[],
	managedClasses: readonly string[],
): void {
	const wrapper = api.mapper.toViewElement(item);
	if (!wrapper) return;
	const normalized = typeof styleValue === 'string' ? styleValue.trim() : '';
	const definition = normalized ? getMediaEmbedStyleDefinitionByName(definitions, normalized) : null;
	const nextClass = definition?.className ?? '';
	const merged = replaceClasses(wrapper.getAttribute('class'), managedClasses, nextClass ? [nextClass] : []);
	if (merged) api.writer.setAttribute(wrapper, 'class', merged);
	else api.writer.removeAttribute(wrapper, 'class');
}
