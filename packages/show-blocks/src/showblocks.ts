// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ShowBlocksEditing from './showblocksediting.js';
import ShowBlocksUI from './showblocksui.js';

/** Convenience plugin loading show-blocks editing and UI. */
export default class ShowBlocks extends Plugin {
	static override readonly pluginName = 'ShowBlocks';
	static override readonly requires = [ShowBlocksEditing, ShowBlocksUI];
}
