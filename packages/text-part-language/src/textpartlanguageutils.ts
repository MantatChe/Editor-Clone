// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { TEXT_PART_DIRECTION, TEXT_PART_LANGUAGE } from './constants.js';

type UpcastResult = conversion.UpcastResult;
const MIXED_ATTRIBUTE = Symbol('mixedAttribute');

export function textAtCollapsedPosition(position: model.Position | null): model.Text | null {
	if (!position) return null;
	if (position.textNode instanceof model.Text) return position.textNode;
	if (position.nodeBefore instanceof model.Text) return position.nodeBefore;
	if (position.nodeAfter instanceof model.Text) return position.nodeAfter;
	return null;
}

export function getTextRanges(range: model.Range): Array<{ text: model.Text; range: model.Range }> {
	const ranges: Array<{ text: model.Text; range: model.Range }> = [];
	try {
		for (const step of range.getWalker()) {
			if (step.type === 'text') {
				ranges.push({
					text: step.item.textNode,
					range: new model.Range(step.previousPosition, step.nextPosition),
				});
			}
		}
	} catch {
		const node = range.start.nodeAfter ?? range.start.nodeBefore;
		if (node instanceof model.Text) ranges.push({ text: node, range: model.Range.createOn(node) });
	}
	return ranges;
}

export function getSelectedTextRanges(selection: model.Selection): model.Range[] {
	const ranges: model.Range[] = [];
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) ranges.push(entry.range);
	}
	return ranges;
}

export function selectionHasText(selection: model.Selection): boolean {
	for (const range of selection.getRanges()) {
		if (getTextRanges(range).length > 0) return true;
	}
	return false;
}

export function commonTextAttribute(selection: model.Selection, attributeName: string): string | null {
	let sawText = false;
	let common: string | null | typeof MIXED_ATTRIBUTE = MIXED_ATTRIBUTE;
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			sawText = true;
			const raw = entry.text.getAttribute(attributeName);
			const value = typeof raw === 'string' ? raw : null;
			if (common === MIXED_ATTRIBUTE) {
				common = value;
				continue;
			}
			if (common !== value) return null;
		}
	}
	return sawText && common !== MIXED_ATTRIBUTE ? common : null;
}

export function collapsedTextAttribute(selection: model.Selection, attributeName: string): string | null {
	const explicit = selection.getAttribute(attributeName);
	if (explicit !== undefined) return typeof explicit === 'string' ? explicit : null;
	const text = textAtCollapsedPosition(selection.getFirstPosition());
	const inherited = text?.getAttribute(attributeName);
	return typeof inherited === 'string' ? inherited : null;
}

export function applyTextPartLanguageAttributesToChildren(
	children: UpcastResult[],
	attrs: Record<string, string>,
): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { ...attrs, ...(child.attributes ?? {}) },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applyTextPartLanguageAttributesToChildren(child.children, attrs);
		}
	}
	return children;
}

export function textPartLanguageViewAttributes(
	language: string | null,
	direction: string | null,
): Record<string, string> | null {
	if (!language) return null;
	return {
		lang: language,
		dir: direction === 'rtl' || direction === 'ltr' ? direction : 'ltr',
	};
}

export function hasTextPartLanguageAttributes(text: model.Text): boolean {
	return (
		typeof text.getAttribute(TEXT_PART_LANGUAGE) === 'string' ||
		typeof text.getAttribute(TEXT_PART_DIRECTION) === 'string'
	);
}

export function findTextPartLanguageAncestor(node: view.ViewNode): view.AttributeElement | null {
	let parent = node.parent;
	while (parent) {
		if (
			parent instanceof view.AttributeElement &&
			parent.name === 'span' &&
			(parent.getAttribute('lang') !== undefined || parent.getAttribute('dir') !== undefined)
		) {
			return parent;
		}
		parent = 'parent' in parent ? parent.parent : null;
	}
	return null;
}

export function wrapTextPartLanguage(
	viewText: view.ViewText,
	writer: view.DowncastWriter,
	attrs: Record<string, string>,
	priority: number,
): void {
	const target = findTextPartLanguageWrapTarget(viewText);
	const range = writer.createRange(writer.createPositionBefore(target), writer.createPositionAfter(target));
	writer.wrap(range, writer.createAttributeElement('span', priority, attrs));
}

export function unwrapTextPartLanguage(viewText: view.ViewText, writer: view.DowncastWriter): void {
	const wrapper = findTextPartLanguageAncestor(viewText);
	if (!wrapper) return;
	const range = writer.createRange(
		writer.createPositionAt(wrapper, 0),
		writer.createPositionAt(wrapper, wrapper.maxOffset),
	);
	writer.unwrap(range, wrapper);
}

function findTextPartLanguageWrapTarget(viewText: view.ViewText): view.ViewNode {
	let target: view.ViewNode = viewText;
	let parent = viewText.parent;

	while (parent instanceof view.AttributeElement && parent.parent && !isTextPartLanguageContainer(parent)) {
		target = parent;
		parent = parent.parent;
	}

	return target;
}

function isTextPartLanguageContainer(element: view.AttributeElement): boolean {
	return (
		element.name === 'span' &&
		(element.getAttribute('lang') !== undefined || element.getAttribute('dir') !== undefined)
	);
}
