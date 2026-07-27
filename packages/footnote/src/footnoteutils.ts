// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	FOOTNOTE_ID_ATTRIBUTE,
	FOOTNOTE_ITEM_MODEL,
	FOOTNOTE_REFERENCE_MODEL,
	FOOTNOTE_SECTION_MODEL,
} from './constants.js';

export function readFootnoteId(element: model.Element): string | null {
	const raw = element.getAttribute(FOOTNOTE_ID_ATTRIBUTE);
	if (typeof raw !== 'string' || !raw.trim()) return null;
	return raw.trim();
}

export function collectFootnoteReferenceOrder(root: model.Element): string[] {
	const order: string[] = [];
	const seen = new Set<string>();
	walkElements(root, element => {
		if (element.name !== FOOTNOTE_REFERENCE_MODEL) return;
		const id = readFootnoteId(element);
		if (!id || seen.has(id)) return;
		seen.add(id);
		order.push(id);
	});
	return order;
}

export function resolveFootnoteNumber(footnoteId: string, order: readonly string[]): number {
	const index = order.indexOf(footnoteId);
	return index === -1 ? 0 : index + 1;
}

export function findFootnoteSection(root: model.Element): model.Element | null {
	for (const child of root.getChildren()) {
		if (child instanceof model.Element && child.name === FOOTNOTE_SECTION_MODEL) {
			return child;
		}
	}
	return null;
}

export function createFootnoteId(root: model.Element): string {
	const used = new Set<string>();
	collectFootnoteIds(root, used);
	let index = 1;
	while (used.has(`fn-${index}`)) index++;
	return `fn-${index}`;
}

export function collectReferencedFootnoteIds(root: model.Element): Set<string> {
	const ids = new Set<string>();
	walkElements(root, element => {
		if (element.name !== FOOTNOTE_REFERENCE_MODEL) return;
		const id = readFootnoteId(element);
		if (id) ids.add(id);
	});
	return ids;
}

function collectFootnoteIds(root: model.Element, ids: Set<string>): void {
	walkElements(root, element => {
		if (element.name !== FOOTNOTE_REFERENCE_MODEL && element.name !== FOOTNOTE_ITEM_MODEL) return;
		const id = readFootnoteId(element);
		if (id) ids.add(id);
	});
}

function walkElements(
	parent: model.Element | model.DocumentFragment,
	callback: (element: model.Element) => void,
): void {
	for (const child of parent.getChildren()) {
		if (child instanceof model.Element) {
			callback(child);
			walkElements(child, callback);
		}
	}
}

export function ensureFootnoteSection(writer: model.Writer, root: model.Element): model.Element {
	let section = findFootnoteSection(root);
	if (!section) {
		section = writer.createElement(FOOTNOTE_SECTION_MODEL);
		writer.append(section, root);
	}
	moveFootnoteSectionToEnd(writer, root, section);
	return section;
}

export function moveFootnoteSectionToEnd(writer: model.Writer, root: model.Element, section: model.Element): void {
	const last = root.getChild(root.childCount - 1);
	if (last === section) return;
	writer.move(writer.createRangeOn(section), writer.createPositionAt(root, 'end'));
}

export function insertFootnoteItem(writer: model.Writer, section: model.Element, footnoteId: string): model.Element {
	const item = writer.createElement(FOOTNOTE_ITEM_MODEL, {
		[FOOTNOTE_ID_ATTRIBUTE]: footnoteId,
	});
	const paragraph = writer.createElement('paragraph');
	writer.append(paragraph, item);
	writer.append(item, section);
	return item;
}
