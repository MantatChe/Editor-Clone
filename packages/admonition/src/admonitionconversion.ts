// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { conversion, model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	ADMONITION_CLASS,
	ADMONITION_CONTENT_EDITING_CLASS,
	ADMONITION_CONTENT_MARKER_ATTRIBUTE,
	ADMONITION_CONTENT_MODEL,
	ADMONITION_CONTENT_VIEW,
	ADMONITION_DATA_ICON_ATTRIBUTE,
	ADMONITION_DATA_TYPE_ATTRIBUTE,
	ADMONITION_EDITING_CLASS,
	ADMONITION_EDITING_TYPE_ATTRIBUTE,
	ADMONITION_ICON_ATTRIBUTE,
	ADMONITION_MARKER_ATTRIBUTE,
	ADMONITION_MODEL,
	ADMONITION_TITLE_CLASS,
	ADMONITION_TITLE_EDITING_CLASS,
	ADMONITION_TITLE_ICON_ATTRIBUTE,
	ADMONITION_TITLE_MARKER_ATTRIBUTE,
	ADMONITION_TITLE_MODEL,
	ADMONITION_TITLE_VIEW,
	ADMONITION_TYPE_ATTRIBUTE,
	ADMONITION_VIEW,
} from './constants.js';
import { definitionForType, normalizeType, readAdmonitionConfig } from './admonitionconfig.js';

type UpcastResult = conversion.UpcastResult;

/** Registers upcast, data-downcast, and editing-downcast for admonitions. */
export function registerAdmonitionConversion(editor: Editor): void {
	registerAdmonitionUpcast(editor);
	registerAdmonitionDataDowncast(editor);
	registerAdmonitionEditingDowncast(editor);
}

function registerAdmonitionUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		ADMONITION_TITLE_VIEW,
		({ element, consumable, children }) => {
			if (!isAdmonitionTitleView(element)) return null;
			if (!consumable.consume(element, 'name')) return null;
			return { name: ADMONITION_TITLE_MODEL, children: flattenInlineParagraphWrappers(children) };
		},
		priorities.highest,
	);

	for (const viewName of ['aside', 'div', 'section'] as const) {
		editor.conversion.upcast.onElement(
			viewName,
			({ element, consumable, children }) => {
				const type = readAdmonitionTypeFromView(element);
				if (!type) return null;
				if (!consumable.consume(element, 'name')) return null;
				return normalizeAdmonitionUpcastResult(editor, element, type, children);
			},
			priorities.high,
		);
	}
}

function normalizeAdmonitionUpcastResult(
	editor: Editor,
	element: view.ViewElement,
	type: string,
	children: UpcastResult[],
): conversion.UpcastElementResult {
	const config = readAdmonitionConfig(editor.config.get('admonition'));
	const definition = definitionForType(config, type);
	const title = children.find(
		(child): child is conversion.UpcastElementResult => 'name' in child && child.name === ADMONITION_TITLE_MODEL,
	);
	const bodyChildren = children.filter(child => child !== title);
	const icon = element.getAttribute(ADMONITION_DATA_ICON_ATTRIBUTE);
	return {
		name: ADMONITION_MODEL,
		attributes: {
			[ADMONITION_TYPE_ATTRIBUTE]: type,
			...(icon ? { [ADMONITION_ICON_ATTRIBUTE]: icon } : {}),
		},
		children: [
			title ?? { name: ADMONITION_TITLE_MODEL, children: [{ type: 'text', data: definition.title }] },
			{ name: ADMONITION_CONTENT_MODEL, children: normalizeBodyChildren(editor.model.schema, bodyChildren) },
		],
	};
}

function normalizeBodyChildren(schema: model.Schema, children: UpcastResult[]): UpcastResult[] {
	const normalized: UpcastResult[] = [];
	let inlineBuffer: UpcastResult[] = [];
	const flushInline = () => {
		if (inlineBuffer.length === 0) return;
		normalized.push({ name: 'paragraph', children: flattenInlineParagraphWrappers(inlineBuffer) });
		inlineBuffer = [];
	};

	for (const child of children) {
		if ('name' in child && child.name === ADMONITION_CONTENT_MODEL) {
			flushInline();
			normalized.push(...(child.children ?? []));
			continue;
		}
		if ('name' in child && (child.name === ADMONITION_MODEL || schema.isBlock(child.name))) {
			flushInline();
			normalized.push(child);
			continue;
		}
		inlineBuffer.push(child);
	}
	flushInline();
	return normalized.length > 0 ? normalized : [{ name: 'paragraph' }];
}

function registerAdmonitionDataDowncast(editor: Editor): void {
	editor.conversion.dataDowncast.onInsert(
		ADMONITION_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const admonition = data.item;
			if (!api.consumable.consume(admonition, 'name')) return;

			const type = getAdmonitionType(admonition, editor);
			const attrs = dataAttributesForAdmonition(admonition, type);
			const admonitionView = api.writer.createContainerElement(ADMONITION_VIEW, attrs);
			api.mapper.bindElements(admonition, admonitionView);

			const title = getAdmonitionTitle(admonition);
			const titleView = api.writer.createContainerElement(ADMONITION_TITLE_VIEW, {
				class: ADMONITION_TITLE_CLASS,
			});
			if (title) {
				api.mapper.bindElements(title, titleView);
				api.convertChildren(title, titleView);
			}
			api.writer.append(admonitionView, titleView);

			const content = getAdmonitionContent(admonition);
			if (content) {
				for (const child of content.getChildren()) {
					const viewChild = api.convertItem(child);
					if (viewChild && !viewChild.parent) api.writer.append(admonitionView, viewChild);
				}
			}
		},
		priorities.high,
	);
}

function registerAdmonitionEditingDowncast(editor: Editor): void {
	const dispatcher = editor.conversion.editingDowncast;
	dispatcher.onInsert(
		ADMONITION_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const admonition = data.item;
			if (!api.consumable.consume(admonition, 'name')) return;

			const type = getAdmonitionType(admonition, editor);
			const admonitionView = api.writer.createContainerElement(
				ADMONITION_VIEW,
				editingAttributesForAdmonition(admonition, type),
			);
			api.mapper.bindElements(admonition, admonitionView);
			api.convertChildren(admonition, admonitionView);
		},
		priorities.high,
	);

	dispatcher.onInsert(
		ADMONITION_TITLE_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const title = data.item;
			if (!api.consumable.consume(title, 'name')) return;
			const titleView = api.writer.createEditableElement(ADMONITION_TITLE_VIEW, {
				class: ADMONITION_TITLE_EDITING_CLASS,
				[ADMONITION_TITLE_MARKER_ATTRIBUTE]: 'true',
				[ADMONITION_TITLE_ICON_ATTRIBUTE]: iconForTitle(title, editor),
				'aria-label': 'Admonition title',
			});
			api.mapper.bindElements(title, titleView);
			api.convertChildren(title, titleView);
		},
		priorities.high,
	);

	dispatcher.onInsert(
		ADMONITION_CONTENT_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const content = data.item;
			if (!api.consumable.consume(content, 'name')) return;
			const contentView = api.writer.createEditableElement(ADMONITION_CONTENT_VIEW, {
				class: ADMONITION_CONTENT_EDITING_CLASS,
				[ADMONITION_CONTENT_MARKER_ATTRIBUTE]: 'true',
				'aria-label': 'Admonition content',
			});
			api.mapper.bindElements(content, contentView);
			api.convertChildren(content, contentView);
		},
		priorities.high,
	);

	for (const key of [ADMONITION_TYPE_ATTRIBUTE, ADMONITION_ICON_ATTRIBUTE]) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== ADMONITION_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				const type = getAdmonitionType(data.item, editor);
				rewriteAdmonitionEditingAttributes(api.writer, viewElement, data.item, type, editor);
			},
			priorities.high,
		);
	}
}

function dataAttributesForAdmonition(admonition: model.Element, type: string): Record<string, string> {
	const icon = admonition.getAttribute(ADMONITION_ICON_ATTRIBUTE);
	return {
		class: `${ADMONITION_CLASS} ${ADMONITION_CLASS}-${type}`,
		[ADMONITION_DATA_TYPE_ATTRIBUTE]: type,
		...(typeof icon === 'string' && icon ? { [ADMONITION_DATA_ICON_ATTRIBUTE]: icon } : {}),
	};
}

function editingAttributesForAdmonition(admonition: model.Element, type: string): Record<string, string> {
	return {
		class: `${ADMONITION_EDITING_CLASS} ${ADMONITION_EDITING_CLASS}--${type}`,
		[ADMONITION_MARKER_ATTRIBUTE]: 'true',
		[ADMONITION_EDITING_TYPE_ATTRIBUTE]: type,
		role: 'note',
	};
}

function rewriteAdmonitionEditingAttributes(
	writer: conversion.DowncastConversionApi['writer'],
	viewElement: view.ViewElement,
	admonition: model.Element,
	type: string,
	editor: Editor,
): void {
	writer.setAttribute(viewElement, 'class', `${ADMONITION_EDITING_CLASS} ${ADMONITION_EDITING_CLASS}--${type}`);
	writer.setAttribute(viewElement, ADMONITION_EDITING_TYPE_ATTRIBUTE, type);
	const title = getAdmonitionTitle(admonition);
	const titleView = title ? editor.editing.mapper.toViewElement(title) : null;
	if (titleView)
		writer.setAttribute(titleView, ADMONITION_TITLE_ICON_ATTRIBUTE, iconForAdmonition(admonition, editor));
}

export function getAdmonitionTitle(admonition: model.Element): model.Element | null {
	const first = admonition.getChild(0);
	return first instanceof model.Element && first.name === ADMONITION_TITLE_MODEL ? first : null;
}

export function getAdmonitionContent(admonition: model.Element): model.Element | null {
	const second = admonition.getChild(1);
	return second instanceof model.Element && second.name === ADMONITION_CONTENT_MODEL ? second : null;
}

export function getAdmonitionType(admonition: model.Element, editor: Editor): string {
	const raw = normalizeType(admonition.getAttribute(ADMONITION_TYPE_ATTRIBUTE));
	return raw ?? readAdmonitionConfig(editor.config.get('admonition')).defaultType;
}

export function iconForAdmonition(admonition: model.Element, editor: Editor): string {
	const explicit = admonition.getAttribute(ADMONITION_ICON_ATTRIBUTE);
	if (typeof explicit === 'string' && explicit) return explicit;
	const config = readAdmonitionConfig(editor.config.get('admonition'));
	return definitionForType(config, getAdmonitionType(admonition, editor)).icon ?? '';
}

function iconForTitle(title: model.Element, editor: Editor): string {
	const parent = title.parent;
	return parent instanceof model.Element && parent.name === ADMONITION_MODEL ? iconForAdmonition(parent, editor) : '';
}

function readAdmonitionTypeFromView(element: view.ViewElement): string | null {
	const dataType = normalizeType(element.getAttribute(ADMONITION_DATA_TYPE_ATTRIBUTE));
	if (dataType) return dataType;
	const classes = (element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
	if (!classes.includes(ADMONITION_CLASS) && !classes.includes('callout')) return null;
	for (const className of classes) {
		const match = className.match(/^admonition-([a-z0-9_-]+)$/i) ?? className.match(/^callout-([a-z0-9_-]+)$/i);
		const type = normalizeType(match?.[1]);
		if (type) return type;
	}
	return classes.includes(ADMONITION_CLASS) || classes.includes('callout') ? 'note' : null;
}

function isAdmonitionTitleView(element: view.ViewElement): boolean {
	const classes = (element.getAttribute('class') ?? '').split(/\s+/);
	return classes.includes(ADMONITION_TITLE_CLASS);
}
