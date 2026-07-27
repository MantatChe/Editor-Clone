// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import PlaceholderEditing from './placeholderediting.js';
import { PLACEHOLDER_PLUGIN } from './constants.js';

/** Convenience plugin loading editing-only placeholders for empty blocks. */
export default class Placeholder extends Plugin {
	static override readonly pluginName = PLACEHOLDER_PLUGIN;
	static override readonly requires = [PlaceholderEditing];
}
