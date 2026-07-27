// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import BlockToolbarEditing from './blocktoolbarediting.js';
import BlockToolbarUI from './blocktoolbarui.js';
import { BLOCK_TOOLBAR_PLUGIN } from './constants.js';

/** Convenience plugin for the P20-S02 contextual block toolbar. */
export default class BlockToolbar extends Plugin {
	static override readonly pluginName = BLOCK_TOOLBAR_PLUGIN;
	static override readonly requires = [BlockToolbarEditing, BlockToolbarUI];
}
