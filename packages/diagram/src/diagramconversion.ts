// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import {
	DIAGRAM_ERROR_DATA_ATTRIBUTE,
	DIAGRAM_LANGUAGE_ATTRIBUTE,
	DIAGRAM_LANGUAGE_DATA_ATTRIBUTE,
	DIAGRAM_MODEL,
	DIAGRAM_PREVIEW_DATA_ATTRIBUTE,
	DIAGRAM_SOURCE_ATTRIBUTE,
	DIAGRAM_STATUS_DATA_ATTRIBUTE,
	DIAGRAM_TYPE_ATTRIBUTE,
	DIAGRAM_VIEW,
	DIAGRAM_WIDGET_DATA_ATTRIBUTE,
} from './constants.js';
import {
	escapeHtml,
	normalizeDiagramLanguage,
	normalizeDiagramSource,
	renderDiagramPreview,
	type DiagramRenderer,
	type DiagramPreviewResult,
} from './diagramutils.js';

interface DiagramConfigSnapshot {
	readonly defaultLanguage?: unknown;
	readonly renderer?: unknown;
}

export function registerDiagramUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		DIAGRAM_VIEW,
		({ element, consumable }) => {
			const language = readDiagramLanguage(element);
			if (!language) return null;
			const source = normalizeDiagramSource(extractViewText(element));
			if (!source) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: DIAGRAM_MODEL,
				attributes: {
					[DIAGRAM_TYPE_ATTRIBUTE]: language,
					[DIAGRAM_SOURCE_ATTRIBUTE]: source,
				},
				children: [],
			};
		},
		priorities.highest,
	);
}

export function registerDiagramDataDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onInsert(
		DIAGRAM_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== DIAGRAM_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const viewElement = createDataDiagramView(data.item, api);
			api.mapper.bindElements(data.item, viewElement);
		},
		priorities.high,
	);

	for (const attribute of [DIAGRAM_LANGUAGE_ATTRIBUTE, DIAGRAM_SOURCE_ATTRIBUTE]) {
		dispatcher.onAttribute(
			attribute,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== DIAGRAM_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${attribute}`)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				writeDataDiagramView(viewElement, data.item, api);
			},
			priorities.high,
		);
	}
}

export function registerDiagramEditingDowncast(editor: Editor): void {
	const dispatcher = editor.conversion.editingDowncast;
	dispatcher.onInsert(
		DIAGRAM_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== DIAGRAM_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const wrapper = api.writer.createContainerElement('div');
			writeEditingDiagramView(wrapper, data.item, api, editor);
			markDiagramWidget(wrapper, api.writer);
			api.mapper.bindElements(data.item, wrapper);
		},
		priorities.high,
	);

	for (const attribute of [DIAGRAM_LANGUAGE_ATTRIBUTE, DIAGRAM_SOURCE_ATTRIBUTE]) {
		dispatcher.onAttribute(
			attribute,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== DIAGRAM_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${attribute}`)) return;
				const wrapper = api.mapper.toViewElement(data.item);
				if (!wrapper) return;
				writeEditingDiagramView(wrapper, data.item, api, editor);
				markDiagramWidget(wrapper, api.writer);
			},
			priorities.high,
		);
	}
}

function createDataDiagramView(item: model.Element, api: conversion.DowncastConversionApi): view.ViewElement {
	const pre = api.writer.createContainerElement(DIAGRAM_VIEW);
	writeDataDiagramView(pre, item, api);
	return pre;
}

function writeDataDiagramView(pre: view.ViewElement, item: model.Element, api: conversion.DowncastConversionApi): void {
	const { language, source } = readDiagramAttributes(item);
	api.writer.setAttribute(pre, DIAGRAM_LANGUAGE_DATA_ATTRIBUTE, language);
	api.writer.clear(pre);
	api.writer.append(pre, api.writer.createText(source));
}

function writeEditingDiagramView(
	wrapper: view.ViewElement,
	item: model.Element,
	api: conversion.DowncastConversionApi,
	editor: Editor,
): void {
	const { language, source } = readDiagramAttributes(item, readDefaultLanguage(editor));
	const preview = renderDiagramPreview({ language, source }, readRenderer(editor));
	const className = ['editor-diagram', preview.status === 'error' ? 'editor-diagram_error' : 'editor-diagram_ok'].join(' ');

	api.writer.setAttribute(wrapper, 'class', className);
	api.writer.setAttribute(wrapper, DIAGRAM_WIDGET_DATA_ATTRIBUTE, 'true');
	api.writer.setAttribute(wrapper, DIAGRAM_LANGUAGE_DATA_ATTRIBUTE, language);
	api.writer.setAttribute(wrapper, DIAGRAM_STATUS_DATA_ATTRIBUTE, preview.status);
	api.writer.setAttribute(wrapper, 'title', `${language}: ${source}`);
	api.writer.setAttribute(wrapper, 'aria-label', `Diagram block (${language})`);
	if (preview.error) api.writer.setAttribute(wrapper, DIAGRAM_ERROR_DATA_ATTRIBUTE, preview.error);
	else api.writer.removeAttribute(wrapper, DIAGRAM_ERROR_DATA_ATTRIBUTE);

	api.writer.clear(wrapper);
	api.writer.append(wrapper, createSourcePane(language, source, api.writer));
	api.writer.append(wrapper, createPreviewPane(preview, api.writer));
}

function createSourcePane(language: string, source: string, writer: view.DowncastWriter): view.ViewElement {
	const pane = writer.createContainerElement('div', { class: 'editor-diagram__source' });
	const label = writer.createContainerElement('div', { class: 'editor-diagram__source-label' });
	writer.append(label, writer.createText(`${language} source`));
	const pre = writer.createContainerElement('pre', {
		class: 'editor-diagram__source-code',
		[DIAGRAM_LANGUAGE_DATA_ATTRIBUTE]: language,
	});
	const code = writer.createContainerElement('code');
	writer.append(code, writer.createText(source));
	writer.append(pre, code);
	writer.append(pane, label);
	writer.append(pane, pre);
	return pane;
}

function createPreviewPane(preview: DiagramPreviewResult, writer: view.DowncastWriter): view.ViewElement {
	const pane = writer.createContainerElement('div', {
		class: `editor-diagram__preview editor-diagram__preview_${preview.status}`,
		[DIAGRAM_PREVIEW_DATA_ATTRIBUTE]: preview.status,
	});
	const label = writer.createContainerElement('div', { class: 'editor-diagram__preview-label' });
	writer.append(label, writer.createText(preview.status === 'error' ? 'Preview error' : 'Preview'));
	writer.append(pane, label);
	writer.append(pane, createPreviewRawElement(preview, writer.document));
	return pane;
}

function createPreviewRawElement(
	preview: DiagramPreviewResult,
	viewDocument: view.ViewDocument | null,
): view.RawElement {
	const raw = new view.RawElement(viewDocument, 'div') as view.RawElement & { _domValue: Node | null };
	if (preview.domNode) {
		raw._domValue = preview.domNode;
		return raw;
	}
	if (typeof globalThis.DOMParser !== 'function') return raw;
	const html = `<div class="editor-diagram__preview-content">${preview.html}</div>`;
	const document = new globalThis.DOMParser().parseFromString(html, 'text/html');
	raw._domValue = document.body.firstElementChild?.cloneNode(true) ?? null;
	return raw;
}

function markDiagramWidget(wrapper: view.ViewElement, writer: view.DowncastWriter): void {
	toWidget(writer, wrapper, { label: 'Diagram block', className: 'editor-diagram-widget' });
}

function readDiagramAttributes(
	item: model.Element,
	fallbackLanguage = 'mermaid',
): { language: string; source: string } {
	return {
		language: normalizeDiagramLanguage(item.getAttribute(DIAGRAM_LANGUAGE_ATTRIBUTE), fallbackLanguage),
		source: normalizeDiagramSource(item.getAttribute(DIAGRAM_SOURCE_ATTRIBUTE)) ?? '',
	};
}

function readDiagramLanguage(element: view.ViewElement): string | null {
	const value = element.getAttribute(DIAGRAM_LANGUAGE_DATA_ATTRIBUTE);
	return typeof value === 'string' ? normalizeDiagramLanguage(value) : null;
}

function readDefaultLanguage(editor: Editor): string {
	const config = editor.config.get('diagram') as DiagramConfigSnapshot | undefined;
	return normalizeDiagramLanguage(config?.defaultLanguage);
}

function readRenderer(editor: Editor): DiagramRenderer | null {
	const config = editor.config.get('diagram') as DiagramConfigSnapshot | undefined;
	return typeof config?.renderer === 'function' ? (config.renderer as DiagramRenderer) : null;
}

function extractViewText(element: view.ViewElement): string {
	let out = '';
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewText) out += child.data;
		else if (child instanceof view.ViewElement) out += extractViewText(child);
	}
	return out;
}

export function diagramDataFallbackHtml(language: string, source: string): string {
	return `<pre ${DIAGRAM_LANGUAGE_DATA_ATTRIBUTE}="${escapeHtml(normalizeDiagramLanguage(language))}">${escapeHtml(normalizeDiagramSource(source) ?? '')}</pre>`;
}
