// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FindAndReplaceEditing from './findandreplaceediting.js';
import FindAndReplaceUI from './findandreplaceui.js';

/** Convenience plugin loading find/replace editing and UI. */
export default class FindAndReplace extends Plugin {
	static override readonly pluginName = 'FindAndReplace';
	static override readonly requires = [FindAndReplaceEditing, FindAndReplaceUI];
}
