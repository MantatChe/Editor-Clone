// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import { MEDIA_EMBED_CLASS, MEDIA_EMBED_MARKER } from '../constants.js';
import {
	AUDIO_ASSET_ID_ATTRIBUTE,
	AUDIO_EMBED_CLASS,
	AUDIO_EMBED_MARKER,
	AUDIO_EMBED_MODEL,
	AUDIO_EMBED_VIEW,
	AUDIO_MIME_TYPE_ATTRIBUTE,
	AUDIO_PROVIDER_ID,
	AUDIO_PROVIDER_VIEW,
	AUDIO_SOURCE_ATTRIBUTE,
	AUDIO_TITLE_ATTRIBUTE,
} from './constants.js';
import {
	audioControlAttributes,
	audioDataAttributes,
	audioModelAttributes,
	compactAttributes,
	readAudioAttributesFromViewElement,
	readAudioDataOutputMode,
	readAudioEmbedFromModel,
	type AudioEmbedSnapshot,
} from './audioembedutils.js';

const AUDIO_MODEL_ATTRIBUTES = [
	AUDIO_SOURCE_ATTRIBUTE,
	AUDIO_ASSET_ID_ATTRIBUTE,
	AUDIO_MIME_TYPE_ATTRIBUTE,
	AUDIO_TITLE_ATTRIBUTE,
] as const;

export function registerAudioEmbedUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		AUDIO_EMBED_VIEW,
		({ element, consumable }) => {
			const attrs = readAudioAttributesFromViewElement(element);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: AUDIO_EMBED_MODEL,
				attributes: audioModelAttributes(attrs),
				children: [],
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		AUDIO_PROVIDER_VIEW,
		({ element, consumable }) => {
			if (!isAudioProviderWrapper(element)) return null;
			const attrs = readAudioAttributesFromProviderWrapper(element);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: AUDIO_EMBED_MODEL,
				attributes: audioModelAttributes(attrs),
				children: [],
			};
		},
		priorities.highest,
	);
}

export function registerAudioEmbedDataDowncast(dispatcher: conversion.DowncastDispatcher, editor: Editor): void {
	registerAudioEmbedDowncast(dispatcher, editor, false);
}

export function registerAudioEmbedEditingDowncast(dispatcher: conversion.DowncastDispatcher, editor: Editor): void {
	registerAudioEmbedDowncast(dispatcher, editor, true);
}

function registerAudioEmbedDowncast(dispatcher: conversion.DowncastDispatcher, editor: Editor, editing: boolean): void {
	dispatcher.onInsert(
		AUDIO_EMBED_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== AUDIO_EMBED_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const viewElement = editing
				? createEditingAudioEmbedView(editor, data.item, api)
				: createDataAudioEmbedView(editor, data.item, api);
			if (!viewElement) return;
			api.mapper.bindElements(data.item, viewElement);
		},
		priorities.high,
	);

	for (const attribute of AUDIO_MODEL_ATTRIBUTES) {
		dispatcher.onAttribute(
			attribute,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== AUDIO_EMBED_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${attribute}`)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				if (editing) rewriteEditingAudioEmbedView(editor, viewElement, data.item, api);
				else rewriteDataAudioEmbedView(editor, viewElement, data.item, api);
			},
			priorities.high,
		);
	}
}

function createDataAudioEmbedView(
	editor: Editor,
	item: model.Element,
	api: conversion.DowncastConversionApi,
): view.ViewElement | null {
	const snapshot = readAudioEmbedFromModel(editor, item);
	if (!snapshot) return null;
	return readAudioDataOutputMode(editor) === 'provider'
		? createProviderDataAudioView(editor, snapshot, api.writer)
		: createSemanticDataAudioView(editor, snapshot, api.writer);
}

function rewriteDataAudioEmbedView(
	editor: Editor,
	viewElement: view.ViewElement,
	item: model.Element,
	api: conversion.DowncastConversionApi,
): void {
	const snapshot = readAudioEmbedFromModel(editor, item);
	if (!snapshot) return;
	if (readAudioDataOutputMode(editor) === 'provider') {
		writeProviderWrapperAttributes(viewElement, snapshot, api.writer);
		api.writer.clear(viewElement);
		api.writer.append(viewElement, createSemanticDataAudioView(editor, snapshot, api.writer));
	} else {
		writeAudioElementAttributes(editor, viewElement, snapshot, api.writer);
		api.writer.clear(viewElement);
	}
}

function createSemanticDataAudioView(
	editor: Editor,
	snapshot: AudioEmbedSnapshot,
	writer: view.DowncastWriter,
): view.ContainerElement {
	const audio = writer.createContainerElement(AUDIO_EMBED_VIEW);
	writeAudioElementAttributes(editor, audio, snapshot, writer);
	return audio;
}

function createProviderDataAudioView(
	editor: Editor,
	snapshot: AudioEmbedSnapshot,
	writer: view.DowncastWriter,
): view.ContainerElement {
	const wrapper = writer.createContainerElement(AUDIO_PROVIDER_VIEW);
	writeProviderWrapperAttributes(wrapper, snapshot, writer);
	writer.append(wrapper, createSemanticDataAudioView(editor, snapshot, writer));
	return wrapper;
}

function writeAudioElementAttributes(
	editor: Editor,
	audio: view.ViewElement,
	snapshot: AudioEmbedSnapshot,
	writer: view.DowncastWriter,
): void {
	replaceAttributes(audio, audioControlAttributes(editor, snapshot), writer);
}

function writeProviderWrapperAttributes(
	wrapper: view.ViewElement,
	snapshot: AudioEmbedSnapshot,
	writer: view.DowncastWriter,
): void {
	replaceAttributes(
		wrapper,
		compactAttributes({
			class: MEDIA_EMBED_CLASS,
			[MEDIA_EMBED_MARKER]: 'true',
			[AUDIO_EMBED_MARKER]: 'true',
			'data-provider': AUDIO_PROVIDER_ID,
			'data-url': snapshot.src,
			...audioDataAttributes(snapshot),
		}),
		writer,
	);
}

function createEditingAudioEmbedView(
	editor: Editor,
	item: model.Element,
	api: conversion.DowncastConversionApi,
): view.ContainerElement | null {
	const snapshot = readAudioEmbedFromModel(editor, item);
	if (!snapshot) return null;
	const wrapper = api.writer.createContainerElement(AUDIO_PROVIDER_VIEW);
	rewriteEditingAudioEmbedView(editor, wrapper, item, api);
	toWidget(api.writer, wrapper, {
		label: editor.t('Audio embed'),
		className: 'editor-audio-embed-widget',
	});
	return wrapper;
}

function rewriteEditingAudioEmbedView(
	editor: Editor,
	wrapper: view.ViewElement,
	item: model.Element,
	api: conversion.DowncastConversionApi,
): void {
	const snapshot = readAudioEmbedFromModel(editor, item);
	if (!snapshot) return;
	replaceAttributes(
		wrapper,
		compactAttributes({
			class: `${MEDIA_EMBED_CLASS} ${AUDIO_EMBED_CLASS}`,
			[AUDIO_EMBED_MARKER]: 'true',
			'data-provider': AUDIO_PROVIDER_ID,
			...audioDataAttributes(snapshot),
			'aria-label': audioAriaLabel(snapshot),
			title: snapshot.title ?? snapshot.playableSrc ?? snapshot.assetId,
		}),
		api.writer,
	);
	api.writer.clear(wrapper);
	api.writer.append(wrapper, createEditingAudioSummary(snapshot, api.writer));
	if (snapshot.playableSrc) api.writer.append(wrapper, createEditingAudioControl(editor, snapshot, api.writer));
	else api.writer.append(wrapper, createEditingAudioPlaceholder(snapshot, api.writer));
	toWidget(api.writer, wrapper, {
		label: editor.t('Audio embed'),
		className: 'editor-audio-embed-widget',
	});
}

function createEditingAudioSummary(snapshot: AudioEmbedSnapshot, writer: view.DowncastWriter): view.ViewElement {
	const summary = writer.createContainerElement('div', { class: 'editor-audio-embed__summary' });
	const label = writer.createContainerElement('span', { class: 'editor-audio-embed__label' });
	writer.append(label, writer.createText('Audio'));
	const meta = writer.createContainerElement('span', { class: 'editor-audio-embed__meta' });
	writer.append(meta, writer.createText(snapshot.title ?? snapshot.src ?? snapshot.assetId ?? 'Uploaded asset'));
	writer.append(summary, label);
	writer.append(summary, meta);
	return summary;
}

function createEditingAudioControl(
	editor: Editor,
	snapshot: AudioEmbedSnapshot,
	writer: view.DowncastWriter,
): view.UIElement {
	const audio = writer.createUIElement(AUDIO_EMBED_VIEW);
	const { src, ...attributes } = audioControlAttributes(editor, snapshot);
	replaceAttributes(
		audio,
		compactAttributes({
			...attributes,
			...(src ? { 'data-preview-src': src } : {}),
			class: 'editor-audio-embed__control',
		}),
		writer,
	);
	return audio;
}

function createEditingAudioPlaceholder(snapshot: AudioEmbedSnapshot, writer: view.DowncastWriter): view.ViewElement {
	const placeholder = writer.createContainerElement('span', {
		class: 'editor-audio-embed__placeholder',
		'aria-hidden': 'true',
	});
	writer.append(placeholder, writer.createText(`Audio asset ${snapshot.assetId ?? 'reference'} has no playable URL`));
	return placeholder;
}

function audioAriaLabel(snapshot: AudioEmbedSnapshot): string {
	return `Audio embed${snapshot.title ? `: ${snapshot.title}` : ''}`;
}

function readAudioAttributesFromProviderWrapper(
	element: view.ViewElement,
): ReturnType<typeof readAudioAttributesFromViewElement> {
	const direct = readAudioAttributesFromViewElement(element);
	if (direct) return direct;
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name !== AUDIO_EMBED_VIEW) continue;
		return readAudioAttributesFromViewElement(child);
	}
	return null;
}

function isAudioProviderWrapper(element: view.ViewElement): boolean {
	return (
		element.getAttribute(AUDIO_EMBED_MARKER) === 'true' ||
		element.getAttribute('data-provider') === AUDIO_PROVIDER_ID
	);
}

function replaceAttributes(
	element: view.ViewElement,
	attributes: Record<string, string>,
	writer: view.DowncastWriter,
): void {
	for (const key of [...element.getAttributeKeys()]) {
		writer.removeAttribute(element, key);
	}
	for (const [key, value] of Object.entries(attributes)) {
		writer.setAttribute(element, key, value);
	}
}
