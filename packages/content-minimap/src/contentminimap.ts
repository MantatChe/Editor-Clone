// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ContentMinimapEditing from './minimapediting.js';
import ContentMinimapUI from './minimapui.js';

/** Convenience plugin loading content-minimap editing and UI. */
export default class ContentMinimap extends Plugin {
	static override readonly pluginName = 'ContentMinimap';
	static override readonly requires = [ContentMinimapEditing, ContentMinimapUI];
}
