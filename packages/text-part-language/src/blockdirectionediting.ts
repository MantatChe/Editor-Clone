// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, type conversion } from '@editor-clone/engine';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import BlockDirectionCommand, { normalizeBlockDirection } from './blockdirectioncommand.js';
import { BLOCK_DIRECTION_ATTRIBUTE, BLOCK_DIRECTION_COMMAND } from './constants.js';

const BLOCK_VIEW_TO_MODEL = {
	p: 'paragraph',
	h1: 'heading1',
	h2: 'heading2',
	h3: 'heading3',
	h4: 'heading4',
	h5: 'heading5',
	h6: 'heading6',
} as const;

/** Registers block writing-direction schema, conversion, and command behavior. */
export default class BlockDirectionEditing extends Plugin {
	static override readonly pluginName = 'BlockDirectionEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$block', { allowAttributes: BLOCK_DIRECTION_ATTRIBUTE });

		for (const [viewName, modelName] of Object.entries(BLOCK_VIEW_TO_MODEL)) {
			editor.conversion.upcast.onElement(
				viewName,
				({ element, consumable, children }) => {
					const direction = normalizeBlockDirection(element.getAttribute('dir'));
					if (!direction || !editor.model.schema.isRegistered(modelName)) return null;
					if (!editor.model.schema.checkAttribute(modelName, BLOCK_DIRECTION_ATTRIBUTE)) return null;
					if (!consumable.consume(element, 'name')) return null;
					consumable.consume(element, 'attribute:dir');
					return {
						name: modelName,
						attributes: { [BLOCK_DIRECTION_ATTRIBUTE]: direction },
						children: flattenInlineParagraphWrappers(children),
					};
				},
				priorities.highest,
			);
		}

		registerBlockDirectionDowncast(editor.conversion.dataDowncast);
		registerBlockDirectionDowncast(editor.conversion.editingDowncast);
		editor.addCommand(BLOCK_DIRECTION_COMMAND, new BlockDirectionCommand());
	}

	override afterInit(): void {
		for (const name of ['list', 'listItem']) {
			if (
				this.editor.model.schema.isRegistered(name) &&
				!this.editor.model.schema.checkAttribute(name, BLOCK_DIRECTION_ATTRIBUTE)
			) {
				this.editor.model.schema.extend(name, { allowAttributes: BLOCK_DIRECTION_ATTRIBUTE });
			}
		}
	}
}

function registerBlockDirectionDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onAttribute(
		BLOCK_DIRECTION_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${BLOCK_DIRECTION_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element)) return;
			if (!api.consumable.consume(data.item, `attribute:${BLOCK_DIRECTION_ATTRIBUTE}`)) return;
			if (data.item.name === 'listItem') return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			const direction = normalizeBlockDirection(data.newValue);
			if (direction) api.writer.setAttribute(viewElement, 'dir', direction);
			else api.writer.removeAttribute(viewElement, 'dir');
		},
		priorities.high,
	);
}
