// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontColorEditing from './fontcolorediting.js';
import FontBackgroundColorEditing from './fontbackgroundcolorediting.js';

/** Editing aggregate for P1-S07 font foreground/background color. */
export default class ColorEditing extends Plugin {
	static override readonly pluginName = 'ColorEditing';
	static override readonly requires = [FontColorEditing, FontBackgroundColorEditing];
}
