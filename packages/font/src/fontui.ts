// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontFamilyUI from './fontfamilyui.js';
import FontSizeUI from './fontsizeui.js';

/** UI aggregate for P1-S06 font family and size dropdowns. */
export default class FontUI extends Plugin {
	static override readonly pluginName = 'FontUI';
	static override readonly requires = [FontFamilyUI, FontSizeUI];
}
