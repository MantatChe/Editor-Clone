// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import EnhancedSourceEditingEditing from './enhancedsourceeditingediting.js';
import EnhancedSourceEditingUI from './enhancedsourceeditingui.js';

/** Convenience plugin loading CodeMirror enhanced source editing. */
export default class EnhancedSourceEditing extends Plugin {
	static override readonly pluginName = 'EnhancedSourceEditing';
	static override readonly requires = [EnhancedSourceEditingEditing, EnhancedSourceEditingUI];
}
