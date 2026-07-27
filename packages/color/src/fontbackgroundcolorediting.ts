// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { FONT_BACKGROUND_COLOR, normalizeCssColor } from './colorutils.js';
import { DEFAULT_BACKGROUND_COLOR_OPTIONS } from './coloroptions.js';
import { initColorStyleAttributeEditing } from './coloreditingutils.js';

export const FONT_BACKGROUND_COLOR_ATTR_PRIORITY = 4;

/** Registers the `fontBackgroundColor` model attribute, conversion and command. */
export default class FontBackgroundColorEditing extends Plugin {
	static override readonly pluginName = 'ColorFontBackgroundColorEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		this.editor.config.define({
			color: {
				fontBackgroundColor: {
					options: DEFAULT_BACKGROUND_COLOR_OPTIONS,
				},
			},
		});

		initColorStyleAttributeEditing(this, {
			attributeKey: FONT_BACKGROUND_COLOR,
			commandName: 'fontBackgroundColor',
			styleProperty: 'background-color',
			priority: FONT_BACKGROUND_COLOR_ATTR_PRIORITY,
			normalize: normalizeCssColor,
		});
	}
}
