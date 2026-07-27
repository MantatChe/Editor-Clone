// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import ColorCommand from './colorcommand.js';
import {
	applyInlineStyleAttributesToChildren,
	unwrapStyleAttribute,
	wrapStyleAttribute,
	type StringAttributeNormalizer,
} from './colorutils.js';

export interface ColorStyleAttributeEditingConfig {
	readonly attributeKey: string;
	readonly commandName: string;
	readonly styleProperty: 'color' | 'background-color';
	readonly priority: number;
	readonly normalize: StringAttributeNormalizer;
}

const SPAN_UPCAST_REGISTERED = new WeakSet<Editor>();

export function initColorStyleAttributeEditing(plugin: Plugin, config: ColorStyleAttributeEditingConfig): void {
	const editor = plugin.editor;
	if (!editor.model.schema.checkAttribute('$text', config.attributeKey)) {
		editor.model.schema.extend('$text', { allowAttributes: config.attributeKey });
	}
	editor.model.schema.setAttributeProperties(config.attributeKey, { isFormatting: true });
	registerSpanStyleUpcast(plugin);
	registerDowncast(plugin, 'dataDowncast', config);
	registerDowncast(plugin, 'editingDowncast', config);
	if (!editor.commands.get(config.commandName)) {
		editor.addCommand(config.commandName, new ColorCommand(config.attributeKey, config.normalize));
	}
}

export function registerSpanStyleUpcast(plugin: Plugin): void {
	const editor = plugin.editor;
	if (SPAN_UPCAST_REGISTERED.has(editor)) return;
	SPAN_UPCAST_REGISTERED.add(editor);

	editor.conversion.upcast.onElement(
		'span',
		({ element, consumable, children }) => {
			const style = element.getAttribute('style') ?? '';
			if (!style) return null;
			const before = JSON.stringify(children);
			const converted = applyInlineStyleAttributesToChildren(children.slice(), style, editor.model.schema);
			if (JSON.stringify(converted) === before) return null;
			const tokens: Array<`styles:${string}`> = [
				'styles:color',
				'styles:background-color',
				'styles:background',
				'styles:font-family',
				'styles:font-size',
				'styles:font-weight',
				'styles:font-style',
				'styles:text-decoration',
			];
			for (const token of tokens) {
				consumable.consume(element, token);
			}
			return {
				name: 'paragraph',
				children: flattenInlineParagraphWrappers(converted),
			};
		},
		priorities.highest,
	);
}

function registerDowncast(
	plugin: Plugin,
	pipeline: 'dataDowncast' | 'editingDowncast',
	config: ColorStyleAttributeEditingConfig,
): void {
	plugin.editor.conversion[pipeline].onAttribute(
		config.attributeKey,
		(_info, data, api) => {
			const text = data.item;
			if (!(text instanceof model.Text)) return;
			if (!api.consumable.consume(text, `attribute:${config.attributeKey}`)) return;

			const viewText = api.mapper.toViewText(text);
			if (!viewText?.parent) return;

			const next = config.normalize(data.newValue);
			if (next === null) {
				unwrapStyleAttribute(viewText, api.writer, config.styleProperty);
				return;
			}

			wrapStyleAttribute(viewText, api.writer, config.styleProperty, next, config.priority);
		},
		priorities.normal,
	);
}
