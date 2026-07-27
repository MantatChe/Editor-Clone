// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import {
	findAdjacentWidget,
	getSelectedWidgetElement,
	insertParagraphAroundWidget,
	isWidgetModelElement,
	moveSelectionAcrossWidget,
	selectWidget,
} from './modelutils.js';

/** Unified object-widget keyboard behavior for Enter, Backspace/Delete, and arrows. */
export default class WidgetKeystrokes extends Plugin {
	static override readonly pluginName = 'WidgetKeystrokes';

	override init(): void {
		this.listenTo(
			this.editor.editing.view,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.isComposing || this.editor.editing.view.isComposing) return;
				if (!this._handleKey(event)) return;
				event.preventDefault();
				evt.stop();
			},
			{ priority: priorities.high },
		);
	}

	private _handleKey(event: KeyboardEvent): boolean {
		const schema = this.editor.model.schema;
		const selection = this.editor.model.selection;
		const selected = getSelectedWidgetElement(selection, schema);
		if (selected) return this._handleSelectedWidget(event, selected);
		return this._handleBoundaryArrow(event);
	}

	private _handleSelectedWidget(event: KeyboardEvent, selected: model.Element): boolean {
		if (event.key === 'Backspace' || event.key === 'Delete') {
			this.editor.model.change(writer => {
				const position = writer.createPositionBefore(selected);
				writer.remove(selected);
				writer.setSelection(position);
			});
			return true;
		}
		if (event.key === 'Enter') {
			this.editor.model.change(writer => {
				insertParagraphAroundWidget(
					writer,
					this.editor.model.schema,
					selected,
					event.shiftKey ? 'before' : 'after',
				);
			});
			return true;
		}
		if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
			this.editor.model.change(writer => moveSelectionAcrossWidget(writer, selected, 'previous'));
			return true;
		}
		if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
			this.editor.model.change(writer => moveSelectionAcrossWidget(writer, selected, 'next'));
			return true;
		}
		return false;
	}

	private _handleBoundaryArrow(event: KeyboardEvent): boolean {
		const direction =
			event.key === 'ArrowLeft' || event.key === 'ArrowUp'
				? 'previous'
				: event.key === 'ArrowRight' || event.key === 'ArrowDown'
					? 'next'
					: null;
		if (!direction) return false;
		const inlineWidgetTarget = findInlineWidgetParagraphBoundary(
			this.editor.model.selection,
			this.editor.model.schema,
			direction,
		);
		if (inlineWidgetTarget) {
			this.editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(inlineWidgetTarget.block, inlineWidgetTarget.offset));
			});
			return true;
		}
		const widget =
			findAdjacentWidget(this.editor.model.selection, this.editor.model.schema, direction) ??
			findAdjacentBlockWidget(this.editor.model.selection, this.editor.model.schema, direction);
		if (!widget) return false;
		if (event.shiftKey) {
			this.editor.model.change(writer => {
				extendSelectionAcrossWidget(writer, this.editor.model.selection, widget, direction);
			});
			return true;
		}
		this.editor.model.change(writer => selectWidget(writer, widget));
		return true;
	}
}

function extendSelectionAcrossWidget(
	writer: model.Writer,
	selection: model.Selection,
	widget: model.Element,
	direction: 'previous' | 'next',
): void {
	const anchor = selection.focus ?? selection.getFirstPosition();
	if (!anchor || !widget.parent) return;

	const target = direction === 'previous' ? writer.createPositionBefore(widget) : writer.createPositionAfter(widget);
	const backward = target.isBefore(anchor);
	writer.setSelection(backward ? new model.Range(target, anchor) : new model.Range(anchor, target), { backward });
}

function findAdjacentBlockWidget(
	selection: model.Selection,
	schema: model.Schema,
	direction: 'previous' | 'next',
): model.Element | null {
	if (!selection.isCollapsed) return null;
	const position = selection.getFirstPosition();
	if (!position) return null;

	let block = position.parent instanceof model.Element ? position.parent : null;
	while (block && !(block.parent instanceof model.RootElement)) {
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	if (!block || !(block.parent instanceof model.RootElement)) return null;

	const index = block.parent.getChildIndex(block);
	if (index === null) return null;
	const adjacent = block.parent.getChild(direction === 'next' ? index + 1 : index - 1);
	return isWidgetModelElement(schema, adjacent) ? adjacent : null;
}

function findInlineWidgetParagraphBoundary(
	selection: model.Selection,
	schema: model.Schema,
	direction: 'previous' | 'next',
): { block: model.Element; offset: number } | null {
	if (!selection.isCollapsed) return null;
	const position = selection.getFirstPosition();
	if (!position) return null;

	const currentBlock = topLevelBlockAtPosition(position, schema);
	if (!currentBlock || !(currentBlock.parent instanceof model.RootElement)) return null;

	const index = currentBlock.parent.getChildIndex(currentBlock);
	if (index === null) return null;
	const adjacentIndex = direction === 'next' ? index + 1 : index - 1;
	const adjacent = currentBlock.parent.getChild(adjacentIndex);
	if (!(adjacent instanceof model.Element) || !containsOnlyInlineWidgets(adjacent, schema)) return null;

	return {
		block: adjacent,
		offset: direction === 'next' ? 0 : adjacent.maxOffset,
	};
}

function topLevelBlockAtPosition(position: model.Position, schema: model.Schema): model.Element | null {
	let current = position.parent instanceof model.Element ? position.parent : null;
	while (current && !(current.parent instanceof model.RootElement)) {
		current = current.parent instanceof model.Element ? current.parent : null;
	}
	return current && schema.isBlock(current) ? current : null;
}

function containsOnlyInlineWidgets(element: model.Element, schema: model.Schema): boolean {
	let foundWidget = false;
	for (const child of element.getChildren()) {
		if (child instanceof model.Text) {
			if (child.data.length > 0) return false;
			continue;
		}
		if (!(child instanceof model.Element) || !schema.isInlineObject(child)) return false;
		foundWidget = true;
	}
	return foundWidget;
}
