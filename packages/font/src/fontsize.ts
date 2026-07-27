// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontSizeEditing from './fontsizeediting.js';
import FontSizeUI from './fontsizeui.js';

/** Font size feature plugin. */
export default class FontSize extends Plugin {
	static override readonly pluginName = 'FontSize';
	static override readonly requires = [FontSizeEditing, FontSizeUI];
}
