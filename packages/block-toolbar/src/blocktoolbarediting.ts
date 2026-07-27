// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { BlockSelectionEditing } from '@editor-clone/block-selection';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { DuplicateBlockCommand, CopyBlockLinkCommand, normalizeBlockLinkId } from './blocktoolbarcommands.js';
import {
	BLOCK_LINK_ID_ATTRIBUTE,
	BLOCK_LINK_ID_VIEW_ATTRIBUTE,
	BLOCK_TOOLBAR_COPY_LINK_COMMAND,
	BLOCK_TOOLBAR_DUPLICATE_COMMAND,
	BLOCK_TOOLBAR_EDITING_PLUGIN,
} from './constants.js';

const UPCAST_BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

type BlockLinkDowncastWriter = Pick<
	view.ViewWriter | conversion.DowncastConversionApi['writer'],
	'setAttribute' | 'removeAttribute'
>;

/** Registers block-toolbar commands and stable block-link data conversion. */
export default class BlockToolbarEditing extends Plugin {
	static override readonly pluginName = BLOCK_TOOLBAR_EDITING_PLUGIN;
	static override readonly requires = [ParagraphEditing, BlockSelectionEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$block', { allowAttributes: BLOCK_LINK_ID_ATTRIBUTE });
		this._registerBlockLinkUpcast();
		registerBlockLinkDowncast(editor.conversion.dataDowncast);
		registerBlockLinkDowncast(editor.conversion.editingDowncast);
		editor.addCommand(BLOCK_TOOLBAR_DUPLICATE_COMMAND, new DuplicateBlockCommand());
		editor.addCommand(BLOCK_TOOLBAR_COPY_LINK_COMMAND, new CopyBlockLinkCommand());
	}

	private _registerBlockLinkUpcast(): void {
		const editor = this.editor;
		for (const viewName of UPCAST_BLOCKS) {
			editor.conversion.upcast.onElement(
				viewName,
				({ element, consumable, children }) => {
					const id = readBlockLinkIdFromViewElement(element);
					if (!id) return null;
					const modelName = modelNameForViewName(viewName);
					if (!editor.model.schema.isRegistered(modelName)) return null;
					if (!consumable.consume(element, 'name')) return null;
					return {
						name: modelName,
						attributes: { [BLOCK_LINK_ID_ATTRIBUTE]: id },
						children: flattenInlineParagraphWrappers(children),
					};
				},
				priorities.highest,
			);
		}
	}
}

export function registerBlockLinkDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onAttribute(
		BLOCK_LINK_ID_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${BLOCK_LINK_ID_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element)) return;
			if (!api.consumable.consume(data.item, `attribute:${BLOCK_LINK_ID_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			writeBlockLinkIdToViewElement(api.writer, viewElement, normalizeBlockLinkId(data.newValue));
		},
		priorities.high,
	);
}

export function readBlockLinkIdFromViewElement(element: view.ViewElement): string | null {
	return normalizeBlockLinkId(element.getAttribute(BLOCK_LINK_ID_VIEW_ATTRIBUTE) ?? element.getAttribute('id'));
}

export function writeBlockLinkIdToViewElement(
	writer: BlockLinkDowncastWriter,
	element: view.ViewElement,
	id: string | null,
): void {
	if (id) {
		writer.setAttribute(element, 'id', id);
		writer.setAttribute(element, BLOCK_LINK_ID_VIEW_ATTRIBUTE, id);
		return;
	}
	writer.removeAttribute(element, 'id');
	writer.removeAttribute(element, BLOCK_LINK_ID_VIEW_ATTRIBUTE);
}

function modelNameForViewName(viewName: string): string {
	return viewName === 'p' ? 'paragraph' : `heading${viewName.slice(1)}`;
}
