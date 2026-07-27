// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import {
	FOOTNOTE_ID_ATTRIBUTE,
	FOOTNOTE_ITEM_MODEL,
	FOOTNOTE_REF_CLASS,
	FOOTNOTE_REFERENCE_MODEL,
	FOOTNOTE_SECTION_CLASS,
	FOOTNOTE_SECTION_MARKER,
	FOOTNOTE_SECTION_MODEL,
} from './constants.js';
import { collectFootnoteReferenceOrder, readFootnoteId, resolveFootnoteNumber } from './footnoteutils.js';

export function registerFootnoteUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		'sup',
		({ element, consumable }) => {
			const classes = (element.getAttribute('class') ?? '').split(/\s+/);
			if (!classes.includes(FOOTNOTE_REF_CLASS)) return null;
			const id = element.getAttribute('data-footnote-id');
			if (!id?.trim() || !consumable.consume(element, 'name')) return null;
			return {
				name: FOOTNOTE_REFERENCE_MODEL,
				attributes: { [FOOTNOTE_ID_ATTRIBUTE]: id.trim() },
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'section',
		({ element, consumable }) => {
			if (!isFootnoteSection(element)) return null;
			if (!consumable.consume(element, 'name')) return null;
			const items: conversion.UpcastElementResult[] = [];
			for (const child of element.getChildren()) {
				if (!(child instanceof view.ViewElement) || child.name !== 'ol') continue;
				for (const li of child.getChildren()) {
					if (!(li instanceof view.ViewElement) || li.name !== 'li') continue;
					const item = footnoteItemFromViewLi(li);
					if (!item) continue;
					consumable.consume(li, 'name');
					items.push(item);
				}
			}
			return { name: FOOTNOTE_SECTION_MODEL, children: items };
		},
		priorities.high,
	);
}

export function registerFootnoteDowncast(
	dispatcher: conversion.DowncastDispatcher,
	editor: Editor,
	editing: boolean,
): void {
	dispatcher.onInsert(
		FOOTNOTE_REFERENCE_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== FOOTNOTE_REFERENCE_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const id = readFootnoteId(data.item);
			const root = editor.model.getRoot('main');
			const order = root ? collectFootnoteReferenceOrder(root) : [];
			const number = id ? resolveFootnoteNumber(id, order) : 0;
			const sup = api.writer.createContainerElement('sup', {
				class: FOOTNOTE_REF_CLASS,
				'data-footnote-id': id ?? '',
			});
			api.writer.append(sup, api.writer.createText(number > 0 ? String(number) : ''));
			if (editing) {
				api.writer.setAttribute(sup, 'contenteditable', 'false');
			}
			api.mapper.bindElements(data.item, sup);
		},
		priorities.high,
	);

	dispatcher.onInsert(
		FOOTNOTE_SECTION_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== FOOTNOTE_SECTION_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const section = api.writer.createContainerElement('section', {
				class: editing ? `${FOOTNOTE_SECTION_CLASS} editor-footnotes` : FOOTNOTE_SECTION_CLASS,
				[FOOTNOTE_SECTION_MARKER]: 'true',
				'aria-label': editing ? editor.t('Footnotes') : 'Footnotes',
			});
			const list = api.writer.createContainerElement('ol');
			api.writer.append(section, list);
			api.mapper.bindElements(data.item, section);
			for (const child of data.item.getChildren()) {
				if (child instanceof model.Element && child.name === FOOTNOTE_ITEM_MODEL) {
					appendFootnoteItemView(child, list, api, editing);
				}
			}
		},
		priorities.high,
	);

	dispatcher.onInsert(
		FOOTNOTE_ITEM_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== FOOTNOTE_ITEM_MODEL) return;
			if (api.mapper.toViewElement(data.item)) return;
			const parent = data.item.parent;
			if (!(parent instanceof model.Element) || parent.name !== FOOTNOTE_SECTION_MODEL) return;
			const sectionView = api.mapper.toViewElement(parent);
			if (!sectionView) return;
			const list = findDescendantViewElement(sectionView, 'ol');
			if (!list) return;
			appendFootnoteItemView(data.item, list, api, editing);
		},
		priorities.high,
	);
}

function appendFootnoteItemView(
	item: model.Element,
	list: view.ViewElement,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): void {
	if (!api.consumable.consume(item, 'name')) return;
	const id = readFootnoteId(item);
	const li = api.writer.createContainerElement('li', {
		...(editing ? { class: 'footnote-item' } : {}),
		'data-footnote-id': id ?? '',
	});
	api.mapper.bindElements(item, li);
	api.writer.append(list, li);
	api.convertChildren(item, li);
}

export function refreshFootnoteReferenceLabels(editor: Editor): void {
	const root = editor.model.getRoot('main');
	if (!root) return;
	const order = collectFootnoteReferenceOrder(root);
	editor.editing.view.change(writer => {
		refreshFootnoteReferencesInParent(root, editor, writer, order);
	});
}

function refreshFootnoteReferencesInParent(
	parent: model.Element | model.DocumentFragment,
	editor: Editor,
	writer: view.ViewWriter,
	order: readonly string[],
): void {
	for (const child of parent.getChildren()) {
		if (child instanceof model.Element) {
			if (child.name === FOOTNOTE_REFERENCE_MODEL) {
				updateReferenceLabel(child, editor, writer, order);
			} else {
				refreshFootnoteReferencesInParent(child, editor, writer, order);
			}
		}
	}
}

function updateReferenceLabel(
	reference: model.Element,
	editor: Editor,
	writer: view.ViewWriter,
	order: readonly string[],
): void {
	const id = readFootnoteId(reference);
	const viewElement = editor.editing.mapper.toViewElement(reference);
	if (!id || !viewElement) return;
	const number = resolveFootnoteNumber(id, order);
	const label = number > 0 ? String(number) : '';
	for (const child of [...viewElement.getChildren()]) {
		writer.remove(child);
	}
	if (label) {
		writer.insert(viewElement, 0, writer.createText(label));
	}
}

function isFootnoteSection(element: view.ViewElement): boolean {
	if (element.getAttribute(FOOTNOTE_SECTION_MARKER) === 'true') return true;
	return (element.getAttribute('class') ?? '').split(/\s+/).includes(FOOTNOTE_SECTION_CLASS);
}

function footnoteItemFromViewLi(li: view.ViewElement): conversion.UpcastElementResult | null {
	const id = li.getAttribute('data-footnote-id')?.trim();
	if (!id) return null;
	const text = extractViewText(li);
	return {
		name: FOOTNOTE_ITEM_MODEL,
		attributes: { [FOOTNOTE_ID_ATTRIBUTE]: id },
		children: [text ? { name: 'paragraph', children: [{ type: 'text', data: text }] } : { name: 'paragraph' }],
	};
}

function extractViewText(element: view.ViewElement): string {
	let out = '';
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewText) out += child.data;
		else if (child instanceof view.ViewElement) out += extractViewText(child);
	}
	return out.trim();
}

function findDescendantViewElement(root: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of root.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const nested = findDescendantViewElement(child, name);
		if (nested) return nested;
	}
	return null;
}
