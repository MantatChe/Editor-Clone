// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import TrailingNodeEditing from './trailingnodeediting.js';
import { TRAILING_NODE_PLUGIN } from './constants.js';

/** Convenience plugin loading the trailing editable-node model invariant. */
export default class TrailingNode extends Plugin {
	static override readonly pluginName = TRAILING_NODE_PLUGIN;
	static override readonly requires = [TrailingNodeEditing];
}
