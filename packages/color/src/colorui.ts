// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontColorUI from './fontcolorui.js';
import FontBackgroundColorUI from './fontbackgroundcolorui.js';

/** UI aggregate for P1-S07 foreground/background color dropdowns. */
export default class ColorUI extends Plugin {
	static override readonly pluginName = 'ColorUI';
	static override readonly requires = [FontColorUI, FontBackgroundColorUI];
}
