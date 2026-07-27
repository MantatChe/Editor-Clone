// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import IndentEditing from './indentediting.js';
import IndentUI from './indentui.js';

/** Aggregate block indentation feature plugin. */
export default class Indent extends Plugin {
	static override readonly pluginName = 'Indent';
	static override readonly requires = [IndentEditing, IndentUI];
}
