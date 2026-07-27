// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ImageEditing, IMAGE_BLOCK, IMAGE_INLINE } from '@editor-clone/image';
import { IMAGE_STYLE } from './constants.js';
import ImageStyleCommand from './imagestylecommand.js';
import { readImageStyleDefinitions } from './imagestyleconfig.js';
import { registerImageStyleDowncast, registerImageStyleUpcast } from './imagestyleconversion.js';

/** Registers imageStyle schema, conversion, and command for block images. */
export default class ImageStyleEditing extends Plugin {
	static override readonly pluginName = 'ImageStyleEditing';
	static override readonly requires = [ImageEditing];

	override init(): void {
		const editor = this.editor;
		const definitions = readImageStyleDefinitions(editor);
		editor.config.define({ image: { styles: definitions } });

		if (
			editor.model.schema.isRegistered(IMAGE_BLOCK) &&
			definitions.some(definition => definition.modelElements.includes(IMAGE_BLOCK))
		) {
			editor.model.schema.extend(IMAGE_BLOCK, { allowAttributes: IMAGE_STYLE });
		}
		if (
			editor.model.schema.isRegistered(IMAGE_INLINE) &&
			definitions.some(definition => definition.modelElements.includes(IMAGE_INLINE))
		) {
			editor.model.schema.extend(IMAGE_INLINE, { allowAttributes: IMAGE_STYLE });
		}

		registerImageStyleUpcast(editor);
		registerImageStyleDowncast(editor.conversion.dataDowncast, editor.conversion.editingDowncast, definitions);

		editor.addCommand('imageStyle', new ImageStyleCommand());
	}
}
