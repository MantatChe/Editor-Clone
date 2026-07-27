// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { FONT_SIZE, normalizeFontSize } from './fontutils.js';
import { initFontAttributeEditing } from './fonteditingutils.js';

export const FONT_SIZE_ATTR_PRIORITY = 3;

/** Registers the `fontSize` model attribute, conversion and command. */
export default class FontSizeEditing extends Plugin {
	static override readonly pluginName = 'FontSizeEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		this.editor.config.define({
			font: {
				size: {
					defaultUnit: 'px',
					input: {
						commitOnBlur: true,
					},
					options: [
						{ title: 'Size', model: null },
						{ title: 'Small', model: '12px' },
						{ title: 'Normal', model: '16px' },
						{ title: 'Large', model: '20px' },
						{ title: 'Huge', model: '28px' },
					],
				},
			},
		});

		initFontAttributeEditing(this, {
			attributeKey: FONT_SIZE,
			commandName: 'fontSize',
			styleProperty: 'font-size',
			priority: FONT_SIZE_ATTR_PRIORITY,
			normalize: normalizeFontSize,
		});
	}
}
