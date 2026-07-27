// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ItalicEditing from './italicediting.js';
import ItalicUI from './italicui.js';

/**
 * Convenience plugin loading {@link ItalicEditing} and {@link ItalicUI}.
 */
export default class Italic extends Plugin {
	static override readonly pluginName = 'Italic';
	static override readonly requires = [ItalicEditing, ItalicUI];
}
