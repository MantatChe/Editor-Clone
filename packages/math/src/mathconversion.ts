// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import type { Editor } from '@editor-clone/core';
import {
	MATH_BLOCK_MODEL,
	MATH_BLOCK_VIEW,
	MATH_DISPLAY_BLOCK,
	MATH_DISPLAY_INLINE,
	MATH_INLINE_MODEL,
	MATH_INLINE_VIEW,
	MATH_SOURCE_ATTRIBUTE,
	MATH_SOURCE_DATA_ATTRIBUTE,
	MATH_VIEW_ATTRIBUTE,
} from './constants.js';
import { mathModelToDisplay, normalizeMathSource, renderMathPreview, type MathDisplayMode } from './mathutils.js';

export function registerMathUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		'math',
		({ element, consumable }) => upcastMathMlElement(element, consumable),
		priorities.high,
	);
	editor.conversion.upcast.onElement(
		MATH_INLINE_VIEW,
		({ element, consumable }) => upcastFormulaElement(element, consumable, MATH_DISPLAY_INLINE),
		priorities.high,
	);
	editor.conversion.upcast.onElement(
		MATH_BLOCK_VIEW,
		({ element, consumable }) => upcastFormulaElement(element, consumable, MATH_DISPLAY_BLOCK),
		priorities.high,
	);
}

export function registerMathDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	for (const modelName of [MATH_INLINE_MODEL, MATH_BLOCK_MODEL]) {
		dispatcher.onInsert(
			modelName,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== modelName) return;
				if (!api.consumable.consume(data.item, 'name')) return;
				const wrapper = createFormulaView(data.item, api, editing);
				api.mapper.bindElements(data.item, wrapper);
			},
			priorities.high,
		);
	}

	dispatcher.onAttribute(
		MATH_SOURCE_ATTRIBUTE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			if (data.item.name !== MATH_INLINE_MODEL && data.item.name !== MATH_BLOCK_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${MATH_SOURCE_ATTRIBUTE}`)) return;
			const wrapper = api.mapper.toViewElement(data.item);
			if (!wrapper) return;
			writeFormulaView(wrapper, data.item, api, editing);
		},
		priorities.high,
	);
}

function upcastFormulaElement(
	element: view.ViewElement,
	consumable: { consume(element: view.ViewElement, type: string): boolean },
	fallbackDisplay: MathDisplayMode,
): conversion.UpcastElementResult | null {
	const explicitDisplay = readFormulaDisplay(element);
	const sourceAttribute = element.getAttribute(MATH_SOURCE_DATA_ATTRIBUTE);

	if (!explicitDisplay && sourceAttribute === undefined) return null;

	const display = explicitDisplay ?? fallbackDisplay;
	if (display !== fallbackDisplay) return null;
	const source = normalizeMathSource(sourceAttribute ?? extractViewText(element));
	if (!source || !consumable.consume(element, 'name')) return null;
	return {
		name: display === 'block' ? MATH_BLOCK_MODEL : MATH_INLINE_MODEL,
		attributes: { [MATH_SOURCE_ATTRIBUTE]: source },
		children: [],
	};
}

function upcastMathMlElement(
	element: view.ViewElement,
	consumable: { consume(element: view.ViewElement, type: string): boolean },
): conversion.UpcastElementResult | null {
	const display = readMathMlDisplay(element);
	const source = normalizeMathSource(readLatexAnnotation(element) ?? extractViewTextWithoutAnnotation(element));
	if (!source || !consumable.consume(element, 'name')) return null;
	return {
		name: display === MATH_DISPLAY_BLOCK ? MATH_BLOCK_MODEL : MATH_INLINE_MODEL,
		attributes: { [MATH_SOURCE_ATTRIBUTE]: source },
		children: [],
	};
}

function readMathMlDisplay(element: view.ViewElement): MathDisplayMode {
	const display = element.getAttribute('display')?.toLowerCase();
	if (display === MATH_DISPLAY_BLOCK) return MATH_DISPLAY_BLOCK;
	return MATH_DISPLAY_INLINE;
}

function readLatexAnnotation(element: view.ViewElement): string | null {
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewElement) {
			if (child.name === 'annotation' && isLatexEncoding(child.getAttribute('encoding'))) {
				const text = extractViewText(child);
				return text.trim() ? text : null;
			}
			const nested = readLatexAnnotation(child);
			if (nested) return nested;
		}
	}
	return null;
}

function isLatexEncoding(value: unknown): boolean {
	if (typeof value !== 'string') return false;
	return /(?:latex|tex)/i.test(value);
}

function extractViewTextWithoutAnnotation(element: view.ViewElement): string {
	let out = '';
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewText) out += child.data;
		else if (child instanceof view.ViewElement && child.name !== 'annotation') {
			out += extractViewTextWithoutAnnotation(child);
		}
	}
	return out;
}

function readFormulaDisplay(element: view.ViewElement): MathDisplayMode | null {
	const marker = element.getAttribute(MATH_VIEW_ATTRIBUTE);
	if (marker === MATH_DISPLAY_INLINE || marker === MATH_DISPLAY_BLOCK) return marker;
	const classes = (element.getAttribute('class') ?? '').split(/\s+/);
	if (classes.includes('editor-math-inline')) return MATH_DISPLAY_INLINE;
	if (classes.includes('editor-math-block')) return MATH_DISPLAY_BLOCK;
	return null;
}

function createFormulaView(
	item: model.Element,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): view.ViewElement {
	const display = mathModelToDisplay(item.name);
	const wrapper = api.writer.createContainerElement(display === 'block' ? MATH_BLOCK_VIEW : MATH_INLINE_VIEW);
	writeFormulaView(wrapper, item, api, editing);
	if (editing) {
		toWidget(api.writer, wrapper, {
			inline: display === 'inline',
			label: display === 'block' ? 'Block formula' : 'Inline formula',
			className: display === 'block' ? 'editor-math-widget-block' : 'editor-math-widget-inline',
		});
	}
	return wrapper;
}

function writeFormulaView(
	wrapper: view.ViewElement,
	item: model.Element,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): void {
	const display = mathModelToDisplay(item.name);
	const source = normalizeMathSource(item.getAttribute(MATH_SOURCE_ATTRIBUTE)) ?? '';
	const preview = renderMathPreview(source, { displayMode: display === 'block' });
	const className = [
		'editor-math',
		display === 'block' ? 'editor-math-block' : 'editor-math-inline',
		preview.status === 'error' ? 'editor-math_error' : '',
		editing ? 'editor-math_editing' : '',
	]
		.filter(Boolean)
		.join(' ');

	api.writer.setAttribute(wrapper, 'class', className);
	api.writer.setAttribute(wrapper, MATH_VIEW_ATTRIBUTE, display);
	api.writer.setAttribute(wrapper, MATH_SOURCE_DATA_ATTRIBUTE, source);
	api.writer.setAttribute(wrapper, 'data-editor-clone-math-status', preview.status);
	if (editing && display === 'inline') api.writer.setAttribute(wrapper, 'style', 'display:inline-block');
	else api.writer.removeAttribute(wrapper, 'style');
	if (preview.error) api.writer.setAttribute(wrapper, 'data-editor-clone-math-error', preview.error);
	else api.writer.removeAttribute(wrapper, 'data-editor-clone-math-error');
	if (editing) {
		api.writer.setAttribute(wrapper, 'title', source);
		api.writer.setAttribute(
			wrapper,
			'aria-label',
			`${display === 'block' ? 'Block' : 'Inline'} formula: ${source}`,
		);
	}

	api.writer.clear(wrapper);
	api.writer.append(wrapper, createPreviewRawElement(preview, api.writer.document));
}

function createPreviewRawElement(
	preview: ReturnType<typeof renderMathPreview>,
	viewDocument: view.ViewDocument | null,
): view.RawElement {
	const raw = new view.RawElement(viewDocument, 'span') as view.RawElement & { _domValue: Node | null };
	if (typeof globalThis.DOMParser !== 'function') return raw;
	const html = `<span class="editor-math__preview editor-math__preview_${preview.status}" data-editor-clone-math-preview="${preview.status}">${preview.html}</span>`;
	const document = new globalThis.DOMParser().parseFromString(html, 'text/html');
	raw._domValue = document.body.firstElementChild?.cloneNode(true) ?? null;
	return raw;
}

function extractViewText(element: view.ViewElement): string {
	let out = '';
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewText) out += child.data;
		else if (child instanceof view.ViewElement) out += extractViewText(child);
	}
	return out;
}
