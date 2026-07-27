// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import BlockSelectionEditing from './blockselectionediting.js';
import { BLOCK_SELECTION_PLUGIN } from './constants.js';

/** Convenience plugin for root-level block selection. */
export default class BlockSelection extends Plugin {
	static override readonly pluginName = BLOCK_SELECTION_PLUGIN;
	static override readonly requires = [BlockSelectionEditing];
}
