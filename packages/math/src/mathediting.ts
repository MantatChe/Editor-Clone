// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import MathCommand from './mathcommand.js';
import { MATH_BLOCK_MODEL, MATH_COMMAND, MATH_INLINE_MODEL, MATH_SOURCE_ATTRIBUTE } from './constants.js';
import { registerMathDowncast, registerMathUpcast } from './mathconversion.js';

/** Registers formula schema, conversion, and the TeX source command. */
export default class MathEditing extends Plugin {
	static override readonly pluginName = 'MathEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;

		schema.register(MATH_INLINE_MODEL, {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
			allowAttributes: MATH_SOURCE_ATTRIBUTE,
		});
		schema.extend('$block', { allowChildren: MATH_INLINE_MODEL });
		schema.register(MATH_BLOCK_MODEL, {
			inheritAllFrom: '$blockObject',
			allowAttributes: MATH_SOURCE_ATTRIBUTE,
		});

		registerMathUpcast(editor);
		registerMathDowncast(editor.conversion.dataDowncast, false);
		registerMathDowncast(editor.conversion.editingDowncast, true);
		editor.addCommand(MATH_COMMAND, new MathCommand());
	}
}
