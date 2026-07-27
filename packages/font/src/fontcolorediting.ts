// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { FONT_COLOR, normalizeColor } from './fontutils.js';
import { initFontAttributeEditing } from './fonteditingutils.js';

export const FONT_COLOR_ATTR_PRIORITY = 5;

/** Registers the `fontColor` model attribute, conversion and command. */
export default class FontColorEditing extends Plugin {
	static override readonly pluginName = 'FontColorEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		this.editor.config.define({
			font: {
				color: {
					options: [
						{ title: 'Default', model: null },
						{ title: 'Black', model: '#000000' },
						{ title: 'Dark Grey', model: '#4d4d4d' },
						{ title: 'Grey', model: '#999999' },
						{ title: 'Light Grey', model: '#e6e6e6' },
						{ title: 'White', model: '#ffffff' },
						{ title: 'Red', model: '#e64c4c' },
						{ title: 'Orange', model: '#e6994c' },
						{ title: 'Yellow', model: '#e6e64c' },
						{ title: 'Green', model: '#4ce64c' },
						{ title: 'Blue', model: '#4c4ce6' },
						{ title: 'Purple', model: '#994ce6' },
					],
				},
			},
		});

		initFontAttributeEditing(this, {
			attributeKey: FONT_COLOR,
			commandName: 'fontColor',
			styleProperty: 'color',
			priority: FONT_COLOR_ATTR_PRIORITY,
			normalize: normalizeColor,
		});
	}
}
