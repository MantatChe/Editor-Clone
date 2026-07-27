// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ParagraphEditing from './paragraphediting.js';
import ParagraphButton from './paragraphbutton.js';

/**
 * Convenience plugin loading {@link ParagraphEditing} and {@link ParagraphButton}.
 */
export default class Paragraph extends Plugin {
	static override readonly pluginName = 'Paragraph';
	static override readonly requires = [ParagraphEditing, ParagraphButton];
}
