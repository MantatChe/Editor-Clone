// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontBackgroundColorEditing from './fontbackgroundcolorediting.js';
import FontBackgroundColorUI from './fontbackgroundcolorui.js';

/** Font background color feature plugin. */
export default class FontBackgroundColor extends Plugin {
	static override readonly pluginName = 'FontBackgroundColor';
	static override readonly requires = [FontBackgroundColorEditing, FontBackgroundColorUI];
}
