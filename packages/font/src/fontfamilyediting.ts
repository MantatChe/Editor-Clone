// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { FONT_FAMILY, normalizeFontFamily } from './fontutils.js';
import { initFontAttributeEditing } from './fonteditingutils.js';

export const FONT_FAMILY_ATTR_PRIORITY = 2;

/** Registers the `fontFamily` model attribute, conversion and command. */
export default class FontFamilyEditing extends Plugin {
	static override readonly pluginName = 'FontFamilyEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		this.editor.config.define({
			font: {
				family: {
					options: [
						{ title: 'Font', model: null },
						{ title: 'Arial', model: 'Arial, sans-serif' },
						{ title: 'Courier New', model: 'Courier New, monospace' },
						{ title: 'Georgia', model: 'Georgia, serif' },
						{ title: 'Times New Roman', model: 'Times New Roman, serif' },
					],
				},
			},
		});

		initFontAttributeEditing(this, {
			attributeKey: FONT_FAMILY,
			commandName: 'fontFamily',
			styleProperty: 'font-family',
			priority: FONT_FAMILY_ATTR_PRIORITY,
			normalize: normalizeFontFamily,
		});
	}
}
