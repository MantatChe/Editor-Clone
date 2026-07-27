// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import HorizontalLineCommand from './horizontallinecommand.js';
import { HORIZONTAL_LINE_MODEL, HORIZONTAL_LINE_VIEW } from './constants.js';

/** Registers the horizontalLine block object, conversion, and command. */
export default class HorizontalLineEditing extends Plugin {
	static override readonly pluginName = 'HorizontalLineEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register(HORIZONTAL_LINE_MODEL, { inheritAllFrom: '$blockObject' });

		editor.conversion.upcast.onElement(
			HORIZONTAL_LINE_VIEW,
			({ element, consumable }) => {
				if (!consumable.consume(element, 'name')) return null;
				return { name: HORIZONTAL_LINE_MODEL };
			},
			priorities.high,
		);

		editor.conversion.for('dataDowncast').elementToElement({
			model: HORIZONTAL_LINE_MODEL,
			view: (_modelElement, { writer }) => writer.createEmptyElement(HORIZONTAL_LINE_VIEW),
		});
		editor.conversion.for('editingDowncast').elementToElement({
			model: HORIZONTAL_LINE_MODEL,
			view: (_modelElement, { writer }) => {
				const hr = writer.createEmptyElement(HORIZONTAL_LINE_VIEW);
				writer.setAttribute(hr, 'class', 'editor-horizontal-line');
				writer.setAttribute(hr, 'data-editor-clone-horizontal-line', 'true');
				writer.setAttribute(hr, 'contenteditable', 'false');
				writer.setAttribute(hr, 'role', 'separator');
				writer.setAttribute(hr, 'aria-label', 'Horizontal line');
				return hr;
			},
		});

		editor.addCommand('horizontalLine', new HorizontalLineCommand());
	}
}
