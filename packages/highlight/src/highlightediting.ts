// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { ColorCommand } from '@editor-clone/color';
import {
	DEFAULT_HIGHLIGHT_OPTIONS,
	HIGHLIGHT,
	applyHighlightToChildren,
	findHighlightByClass,
	findHighlightByStyle,
	findHighlightDefinition,
	firstMarkerHighlightDefinition,
	modelToDropdownOptions,
	normalizeHighlightValue,
	readHighlightOptions,
	unwrapHighlightAttribute,
	wrapHighlightAttribute,
} from './highlightutils.js';

export const HIGHLIGHT_ATTR_PRIORITY = 4;

/** Registers the `highlight` model attribute, conversion and command. */
export default class HighlightEditing extends Plugin {
	static override readonly pluginName = 'HighlightEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		this.editor.config.define({
			highlight: {
				options: DEFAULT_HIGHLIGHT_OPTIONS.map(def => ({
					title: def.title,
					model: def.model,
					className: def.className,
					color: def.color,
					type: def.type,
				})),
			},
		});
		this.editor.model.schema.extend('$text', { allowAttributes: HIGHLIGHT });
		this.editor.model.schema.setAttributeProperties(HIGHLIGHT, { isFormatting: true });
		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');
		this.editor.addCommand('highlight', new HighlightCommand(this));
	}

	private _registerUpcast(): void {
		const register = (tag: 'mark' | 'span') => {
			this.editor.conversion.upcast.onElement(
				tag,
				({ element, consumable, children }) => {
					const definitions = readHighlightOptions(this.editor);
					const byClass = findHighlightByClass(element.getAttribute('class'), definitions);
					const byStyle = findHighlightByStyle(
						element.getAttribute('style'),
						definitions,
						tag === 'mark' ? 'marker' : undefined,
					);
					const definition =
						byClass ?? byStyle ?? (tag === 'mark' ? firstMarkerHighlightDefinition(definitions) : null);
					if (!definition) return null;
					consumable.consume(element, 'classes:highlight');
					for (const className of definition.className.split(/\s+/).filter(Boolean)) {
						consumable.consume(element, `classes:${className}`);
					}
					consumable.consume(element, 'styles:background-color');
					consumable.consume(element, 'styles:background');
					consumable.consume(element, 'styles:color');
					return {
						name: 'paragraph',
						children: flattenInlineParagraphWrappers(
							applyHighlightToChildren(children.slice(), definition.model),
						),
					};
				},
				priorities.high,
			);
		};
		register('mark');
		register('span');
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			HIGHLIGHT,
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				if (!api.consumable.consume(text, `attribute:${HIGHLIGHT}`)) return;

				const viewText = api.mapper.toViewText(text);
				if (!viewText?.parent) return;

				const definition = findHighlightDefinition(data.newValue, readHighlightOptions(this.editor));
				if (!definition) {
					unwrapHighlightAttribute(viewText, api.writer);
					return;
				}

				wrapHighlightAttribute(viewText, api.writer, definition, HIGHLIGHT_ATTR_PRIORITY);
			},
			priorities.normal,
		);
	}
}

export { modelToDropdownOptions };

class HighlightCommand extends ColorCommand {
	private readonly _plugin: HighlightEditing;

	constructor(plugin: HighlightEditing) {
		super(HIGHLIGHT, value => normalizeHighlightValue(value, readHighlightOptions(plugin.editor)));
		this._plugin = plugin;
	}

	override execute(options: { readonly value?: unknown } = {}): void {
		const next = normalizeHighlightValue(options.value, readHighlightOptions(this._plugin.editor));
		if (next !== null && this._getValue() === next) {
			super.execute({ value: null });
			return;
		}
		super.execute(options);
	}
}
