// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { conversion, model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	DETAILS_CLASS,
	DETAILS_COLLAPSED_ATTRIBUTE,
	DETAILS_COLLAPSED_MARKER_ATTRIBUTE,
	DETAILS_CONTENT_CLASS,
	DETAILS_CONTENT_MARKER_ATTRIBUTE,
	DETAILS_CONTENT_MODEL,
	DETAILS_CONTENT_VIEW,
	DETAILS_MARKER_ATTRIBUTE,
	DETAILS_MODEL,
	DETAILS_SUMMARY_CLASS,
	DETAILS_SUMMARY_MODEL,
	DETAILS_SUMMARY_VIEW,
	DETAILS_VIEW,
} from './constants.js';
import { readDetailsConfig } from './detailsconfig.js';

type UpcastResult = conversion.UpcastResult;

/** Registers data/editing converters for details sections. */
export function registerDetailsConversion(editor: Editor): void {
	registerDetailsUpcast(editor);
	registerDetailsDataDowncast(editor);
	registerDetailsEditingDowncast(editor.conversion.editingDowncast);
}

function registerDetailsUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		DETAILS_SUMMARY_VIEW,
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: DETAILS_SUMMARY_MODEL,
				children: flattenInlineParagraphWrappers(children),
			};
		},
		priorities.high,
	);

	editor.conversion.upcast.onElement(
		DETAILS_VIEW,
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			return normalizeDetailsUpcastResult(editor.model.schema, element, children);
		},
		priorities.high,
	);
}

function normalizeDetailsUpcastResult(
	schema: model.Schema,
	element: view.ViewElement,
	children: UpcastResult[],
): conversion.UpcastElementResult {
	const summary = children.find(
		(child): child is conversion.UpcastElementResult => 'name' in child && child.name === DETAILS_SUMMARY_MODEL,
	);
	const bodyChildren = children.filter(child => child !== summary);
	return {
		name: DETAILS_MODEL,
		attributes: { [DETAILS_COLLAPSED_ATTRIBUTE]: element.getAttribute('open') === undefined },
		children: [
			summary ?? { name: DETAILS_SUMMARY_MODEL, children: [{ type: 'text', data: 'Summary' }] },
			{ name: DETAILS_CONTENT_MODEL, children: normalizeBodyChildren(schema, bodyChildren) },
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
		if ('name' in child && child.name === DETAILS_CONTENT_MODEL) {
			flushInline();
			normalized.push(...(child.children ?? []));
			continue;
		}
		if ('name' in child && isBlockLikeUpcastResult(schema, child)) {
			flushInline();
			normalized.push(child);
			continue;
		}
		inlineBuffer.push(child);
	}
	flushInline();
	return normalized.length > 0 ? normalized : [{ name: 'paragraph' }];
}

function isBlockLikeUpcastResult(schema: model.Schema, child: conversion.UpcastElementResult): boolean {
	return child.name === DETAILS_MODEL || schema.isBlock(child.name);
}

function registerDetailsDataDowncast(editor: Editor): void {
	editor.conversion.dataDowncast.onInsert(
		DETAILS_MODEL,
		(info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const details = data.item;
			if (!api.consumable.consume(details, 'name')) return;

			const attrs: Record<string, string> = {};
			if (readDetailsConfig(editor.config.get('details')).serializeCollapsed) {
				const collapsed = details.getAttribute(DETAILS_COLLAPSED_ATTRIBUTE) === true;
				if (!collapsed) attrs.open = 'open';
			}

			const detailsView = api.writer.createContainerElement(DETAILS_VIEW, attrs);
			api.mapper.bindElements(details, detailsView);

			const summary = getDetailsSummary(details);
			const summaryView = api.writer.createContainerElement(DETAILS_SUMMARY_VIEW);
			if (summary) {
				api.mapper.bindElements(summary, summaryView);
				api.convertChildren(summary, summaryView);
			}
			api.writer.append(detailsView, summaryView);

			const content = getDetailsContent(details);
			if (content) {
				for (const child of content.getChildren()) {
					const viewChild = api.convertItem(child);
					if (viewChild && !viewChild.parent) api.writer.append(detailsView, viewChild);
				}
			}
			info.stop();
		},
		priorities.high,
	);
}

function registerDetailsEditingDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onInsert(
		DETAILS_MODEL,
		(info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const details = data.item;
			if (!api.consumable.consume(details, 'name')) return;

			const detailsView = api.writer.createContainerElement(DETAILS_VIEW, detailsEditingAttributes(details));
			api.mapper.bindElements(details, detailsView);
			api.convertChildren(details, detailsView);
			info.stop();
		},
		priorities.high,
	);

	dispatcher.onInsert(
		DETAILS_SUMMARY_MODEL,
		(info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const summary = data.item;
			if (!api.consumable.consume(summary, 'name')) return;
			const summaryView = api.writer.createEditableElement(DETAILS_SUMMARY_VIEW, {
				class: DETAILS_SUMMARY_CLASS,
				'aria-label': 'Details summary',
			});
			api.mapper.bindElements(summary, summaryView);
			api.convertChildren(summary, summaryView);
			info.stop();
		},
		priorities.high,
	);

	dispatcher.onInsert(
		DETAILS_CONTENT_MODEL,
		(info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const content = data.item;
			if (!api.consumable.consume(content, 'name')) return;
			const contentView = api.writer.createEditableElement(DETAILS_CONTENT_VIEW, {
				class: DETAILS_CONTENT_CLASS,
				[DETAILS_CONTENT_MARKER_ATTRIBUTE]: 'true',
				'aria-label': 'Details content',
			});
			api.mapper.bindElements(content, contentView);
			api.convertChildren(content, contentView);
			info.stop();
		},
		priorities.high,
	);

	dispatcher.onAttribute(
		DETAILS_COLLAPSED_ATTRIBUTE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== DETAILS_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${DETAILS_COLLAPSED_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			applyCollapsedEditingAttributes(api.writer, viewElement, data.newValue === true);
		},
		priorities.high,
	);
}

function detailsEditingAttributes(details: model.Element): Record<string, string> {
	const collapsed = details.getAttribute(DETAILS_COLLAPSED_ATTRIBUTE) === true;
	return {
		class: DETAILS_CLASS,
		[DETAILS_MARKER_ATTRIBUTE]: 'true',
		...(collapsed ? { [DETAILS_COLLAPSED_MARKER_ATTRIBUTE]: 'true' } : { open: 'open' }),
	};
}

function applyCollapsedEditingAttributes(
	writer: conversion.DowncastConversionApi['writer'],
	viewElement: view.ViewElement,
	collapsed: boolean,
): void {
	if (collapsed) {
		writer.removeAttribute(viewElement, 'open');
		writer.setAttribute(viewElement, DETAILS_COLLAPSED_MARKER_ATTRIBUTE, 'true');
		return;
	}
	writer.setAttribute(viewElement, 'open', 'open');
	writer.removeAttribute(viewElement, DETAILS_COLLAPSED_MARKER_ATTRIBUTE);
}

export function getDetailsSummary(details: model.Element): model.Element | null {
	const first = details.getChild(0);
	return first instanceof model.Element && first.name === DETAILS_SUMMARY_MODEL ? first : null;
}

export function getDetailsContent(details: model.Element): model.Element | null {
	const second = details.getChild(1);
	return second instanceof model.Element && second.name === DETAILS_CONTENT_MODEL ? second : null;
}
