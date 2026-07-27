// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import GapCursorEditing from './gapcursorediting.js';
import { GAP_CURSOR_PLUGIN } from './constants.js';

/** Convenience plugin loading gap-cursor editing support. */
export default class GapCursor extends Plugin {
	static override readonly pluginName = GAP_CURSOR_PLUGIN;
	static override readonly requires = [GapCursorEditing];
}
