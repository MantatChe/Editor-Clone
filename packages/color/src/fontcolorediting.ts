// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { FONT_COLOR, normalizeCssColorForFormat } from './colorutils.js';
import { DEFAULT_FONT_COLOR_OPTIONS, readColorPickerFormat } from './coloroptions.js';
import { initColorStyleAttributeEditing } from './coloreditingutils.js';

export const FONT_COLOR_ATTR_PRIORITY = 4;

/** Registers the `fontColor` model attribute, conversion and command. */
export default class FontColorEditing extends Plugin {
	static override readonly pluginName = 'ColorFontColorEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		this.editor.config.define({
			color: {
				fontColor: {
					options: DEFAULT_FONT_COLOR_OPTIONS,
				},
			},
		});
		const format = readColorPickerFormat(this.editor, 'color.fontColor');

		initColorStyleAttributeEditing(this, {
			attributeKey: FONT_COLOR,
			commandName: 'fontColor',
			styleProperty: 'color',
			priority: FONT_COLOR_ATTR_PRIORITY,
			normalize: value => normalizeCssColorForFormat(value, format),
		});
	}
}
