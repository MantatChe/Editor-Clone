// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import UnderlineEditing from './underlineediting.js';
import UnderlineUI from './underlineui.js';

/**
 * Convenience plugin loading {@link UnderlineEditing} and {@link UnderlineUI}.
 */
export default class Underline extends Plugin {
	static override readonly pluginName = 'Underline';
	static override readonly requires = [UnderlineEditing, UnderlineUI];
}
