// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import SourceEditingEditing from './sourceeditingediting.js';
import SourceEditingUI from './sourceeditingui.js';

/** Convenience plugin loading plain textarea source editing. */
export default class SourceEditing extends Plugin {
	static override readonly pluginName = 'SourceEditing';
	static override readonly requires = [SourceEditingEditing, SourceEditingUI];
}
