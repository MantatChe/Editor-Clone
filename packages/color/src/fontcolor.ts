// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontColorEditing from './fontcolorediting.js';
import FontColorUI from './fontcolorui.js';

/** Font foreground color feature plugin. */
export default class FontColor extends Plugin {
	static override readonly pluginName = 'FontColor';
	static override readonly requires = [FontColorEditing, FontColorUI];
}
