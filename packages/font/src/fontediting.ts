// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontFamilyEditing from './fontfamilyediting.js';
import FontSizeEditing from './fontsizeediting.js';
import FontColorEditing from './fontcolorediting.js';
import FontBackgroundColorEditing from './fontbackgroundcolorediting.js';

/** Editing aggregate for font family, size, color and background color. */
export default class FontEditing extends Plugin {
	static override readonly pluginName = 'FontEditing';
	static override readonly requires = [FontFamilyEditing, FontSizeEditing, FontColorEditing, FontBackgroundColorEditing];
}
