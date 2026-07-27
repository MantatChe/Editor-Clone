// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { FONT_BACKGROUND_COLOR, normalizeColor } from './fontutils.js';
import { initFontAttributeEditing } from './fonteditingutils.js';

export const FONT_BACKGROUND_COLOR_ATTR_PRIORITY = 6;

/** Registers the `fontBackgroundColor` model attribute, conversion and command. */
export default class FontBackgroundColorEditing extends Plugin {
	static override readonly pluginName = 'FontBackgroundColorEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		this.editor.config.define({
			font: {
				backgroundColor: {
					options: [
						{ title: 'Default', model: null },
						{ title: 'Yellow Highlight', model: '#fdfd96' },
						{ title: 'Green Highlight', model: '#77dd77' },
						{ title: 'Pink Highlight', model: '#ff6961' },
						{ title: 'Blue Highlight', model: '#84b6f4' },
						{ title: 'Purple Highlight', model: '#b39eb5' },
						{ title: 'Orange Highlight', model: '#ffb347' },
					],
				},
			},
		});

		initFontAttributeEditing(this, {
			attributeKey: FONT_BACKGROUND_COLOR,
			commandName: 'fontBackgroundColor',
			styleProperty: 'background-color',
			priority: FONT_BACKGROUND_COLOR_ATTR_PRIORITY,
			normalize: normalizeColor,
		});
	}
}
