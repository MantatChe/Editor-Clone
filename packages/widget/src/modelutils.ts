// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export function isWidgetModelElement(
	schema: model.Schema,
	element: model.Node | null | undefined,
): element is model.Element {
	return element instanceof model.Element && schema.isObject(element) && schema.isSelectable(element);
}

export function getSelectedWidgetElement(selection: model.Selection, schema: model.Schema): model.Element | null {
	const selected = selection.getSelectedElement();
	return isWidgetModelElement(schema, selected) ? selected : null;
}

export function findAdjacentWidget(
	selection: model.Selection,
	schema: model.Schema,
	direction: 'previous' | 'next',
): model.Element | null {
	const position = selection.getFirstPosition();
	if (!position) return null;
	const candidate = direction === 'previous' ? position.nodeBefore : position.nodeAfter;
	return isWidgetModelElement(schema, candidate) ? candidate : null;
}

export function selectWidget(writer: model.Writer, widget: model.Element): void {
	writer.setSelection(model.Range.createOn(widget));
}

export function insertParagraphAroundWidget(
	writer: model.Writer,
	schema: model.Schema,
	widget: model.Element,
	where: 'before' | 'after',
): model.Element | null {
	const position = where === 'before' ? writer.createPositionBefore(widget) : writer.createPositionAfter(widget);
	if (!schema.checkChild(position.parent, 'paragraph')) return null;
	const paragraph = writer.createElement('paragraph');
	writer.insert(paragraph, position);
	writer.setSelection(writer.createPositionAt(paragraph, 0));
	return paragraph;
}

export function moveSelectionAcrossWidget(
	writer: model.Writer,
	widget: model.Element,
	direction: 'previous' | 'next',
): void {
	const position =
		direction === 'previous' ? writer.createPositionBefore(widget) : writer.createPositionAfter(widget);
	writer.setSelection(position);
}
