// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import CommandPaletteRegistry from './commandpaletteregistry.js';
import CommandPaletteUI from './commandpaletteui.js';
import { COMMAND_PALETTE_PLUGIN } from './constants.js';

/** Convenience plugin loading the command palette registry and UI. */
export default class CommandPalette extends Plugin {
	static override readonly pluginName = COMMAND_PALETTE_PLUGIN;
	static override readonly requires = [CommandPaletteRegistry, CommandPaletteUI];
}
