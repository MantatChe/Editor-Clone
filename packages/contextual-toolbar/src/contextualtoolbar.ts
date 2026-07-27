// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ContextualToolbarUI from './contextualtoolbarui.js';
import { CONTEXTUAL_TOOLBAR_PLUGIN } from './constants.js';

/** Convenience plugin for the P20-S03 selected-widget contextual toolbar. */
export default class ContextualToolbar extends Plugin {
	static override readonly pluginName = CONTEXTUAL_TOOLBAR_PLUGIN;
	static override readonly requires = [ContextualToolbarUI];
}
