// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FloatingToolbarUI from './floatingtoolbarui.js';
import { FLOATING_TOOLBAR_PLUGIN } from './constants.js';

/** Convenience plugin for the P20-S01 selection-anchored floating toolbar. */
export default class FloatingToolbar extends Plugin {
	static override readonly pluginName = FLOATING_TOOLBAR_PLUGIN;
	static override readonly requires = [FloatingToolbarUI];
}
