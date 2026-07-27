// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import AlignmentCommand from './alignmentcommand.js';
import { ALIGNMENT_ATTRIBUTE } from './constants.js';
import {
	readAlignmentAllowedBlockNames,
	normalizeAlignmentValue,
	readAlignmentOptions,
	readAlignmentOutputMode,
	type AlignmentOutputMode,
} from './alignmentconfig.js';
import { readAlignmentFromViewElement, writeAlignmentToViewElement } from './alignmentconversion.js';
import type { conversion } from '@editor-clone/engine';

const UPCAST_BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

/** Registers block alignment schema, conversion, and command. */
export default class AlignmentEditing extends Plugin {
	static override readonly pluginName = 'AlignmentEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.config.define({ alignment: { options: readAlignmentOptions(editor), output: 'style', allowedBlocks: undefined } });
		const allowedBlockNames = readAlignmentAllowedBlockNames(editor);
		if (allowedBlockNames === null) {
			editor.model.schema.extend('$block', { allowAttributes: ALIGNMENT_ATTRIBUTE });
			extendRegisteredBlockElements(editor.model.schema);
		} else {
			for (const name of allowedBlockNames) {
				if (editor.model.schema.isRegistered(name)) {
					editor.model.schema.extend(name, { allowAttributes: ALIGNMENT_ATTRIBUTE });
				}
			}
		}

		for (const viewName of UPCAST_BLOCKS) {
			editor.conversion.upcast.onElement(
				viewName,
				({ element, children }) => {
					const alignment = readAlignmentFromViewElement(element);
					if (!alignment) return null;
					const modelName = modelNameForViewName(viewName);
					if (!editor.model.schema.isRegistered(modelName)) return null;
					if (allowedBlockNames && !allowedBlockNames.has(modelName)) return null;
					return {
						name: modelName,
						attributes: { [ALIGNMENT_ATTRIBUTE]: alignment },
						children: flattenInlineParagraphWrappers(children),
					};
				},
				priorities.highest,
			);
		}

		const outputMode = readAlignmentOutputMode(editor);
		registerAlignmentDowncast(editor.conversion.dataDowncast, outputMode, allowedBlockNames);
		registerAlignmentDowncast(editor.conversion.editingDowncast, outputMode, allowedBlockNames);
		registerListItemAlignmentInsertDowncast(editor.conversion.dataDowncast, outputMode, allowedBlockNames);
		registerListItemAlignmentInsertDowncast(editor.conversion.editingDowncast, outputMode, allowedBlockNames);

		editor.addCommand('alignment', new AlignmentCommand(allowedBlockNames));
		registerAlignmentKeystrokes(editor);
		registerEmptyAlignedBlockReset(editor);
	}
}

function extendRegisteredBlockElements(schema: model.Schema): void {
	for (const definition of schema.getDefinitions()) {
		if (definition.name.startsWith('$')) continue;
		if (!definition.isBlock || definition.isObject) continue;
		if (schema.checkAttribute(definition.name, ALIGNMENT_ATTRIBUTE)) continue;
		schema.extend(definition.name, { allowAttributes: ALIGNMENT_ATTRIBUTE });
	}
}

function registerListItemAlignmentInsertDowncast(
	dispatcher: conversion.DowncastDispatcher,
	outputMode: AlignmentOutputMode,
	allowedBlockNames: ReadonlySet<string> | null,
): void {
	dispatcher.onInsert(
		'listItem',
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			if (allowedBlockNames && !allowedBlockNames.has(data.item.name)) return;
			const alignment = normalizeAlignmentValue(data.item.getAttribute(ALIGNMENT_ATTRIBUTE));
			if (!alignment) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			writeAlignmentToViewElement(api.writer, viewElement, alignment, outputMode);
		},
		priorities.low,
	);
}

function registerAlignmentKeystrokes(editor: AlignmentEditing['editor']): void {
	const shortcuts: ReadonlyArray<readonly [string, string]> = [
		['Ctrl+L', 'left'],
		['Ctrl+E', 'center'],
		['Ctrl+R', 'right'],
		['Ctrl+J', 'justify'],
	];

	for (const [keystroke, value] of shortcuts) {
		editor.keystrokes.set(
			keystroke,
			(_event, cancel) => {
				if (editor.editing.view.isComposing) return;
				const command = editor.commands.get('alignment');
				command?.refresh();
				if (!command?.isEnabled) return;
				editor.execute('alignment', { value });
				cancel();
			},
			{ priority: priorities.high },
		);
	}
}

function registerEmptyAlignedBlockReset(editor: AlignmentEditing['editor']): void {
	const view = editor.editing.view;
	editor.listenTo(
		view,
		'keydown',
		(evt, ...args) => {
			const event = args[0] as KeyboardEvent;
			if (event.key !== 'Backspace' || event.isComposing || view.isComposing) return;
			const selection = editor.model.selection;
			if (!selection.isCollapsed) return;
			const position = selection.getFirstPosition();
			const block = position?.parent;
			if (!(block instanceof model.Element)) return;
			if (!editor.model.schema.isBlock(block.name) || !block.isEmpty || !block.hasAttribute(ALIGNMENT_ATTRIBUTE))
				return;

			editor.model.change(writer => {
				writer.removeAttribute(ALIGNMENT_ATTRIBUTE, block);
			});
			event.preventDefault();
			evt.stop();
		},
		{ priority: priorities.high },
	);
}

function registerAlignmentDowncast(
	dispatcher: conversion.DowncastDispatcher,
	outputMode: AlignmentOutputMode,
	allowedBlockNames: ReadonlySet<string> | null,
): void {
	dispatcher.onAttribute(
		ALIGNMENT_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				const parent = data.item.parent;
				if (
					parent instanceof model.Element &&
					api.consumable.test(data.item, `attribute:${ALIGNMENT_ATTRIBUTE}`)
				) {
					api.consumable.consume(data.item, `attribute:${ALIGNMENT_ATTRIBUTE}`);
				}
				return;
			}
			if (!(data.item instanceof model.Element)) return;
			if (!api.consumable.consume(data.item, `attribute:${ALIGNMENT_ATTRIBUTE}`)) return;
			if (allowedBlockNames && !allowedBlockNames.has(data.item.name)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			writeAlignmentToViewElement(api.writer, viewElement, normalizeAlignmentValue(data.newValue), outputMode);
		},
		priorities.high,
	);
}

function modelNameForViewName(viewName: string): string {
	return viewName === 'p' ? 'paragraph' : `heading${viewName.slice(1)}`;
}
