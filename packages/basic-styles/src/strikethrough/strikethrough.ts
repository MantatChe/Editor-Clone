// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import StrikethroughEditing from './strikethroughediting.js';
import StrikethroughUI from './strikethroughui.js';

/**
 * Convenience plugin loading {@link StrikethroughEditing} and {@link StrikethroughUI}.
 */
export default class Strikethrough extends Plugin {
	static override readonly pluginName = 'Strikethrough';
	static override readonly requires = [StrikethroughEditing, StrikethroughUI];
}
