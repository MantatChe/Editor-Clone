// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontFamilyEditing from './fontfamilyediting.js';
import FontFamilyUI from './fontfamilyui.js';

/** Font family feature plugin. */
export default class FontFamily extends Plugin {
	static override readonly pluginName = 'FontFamily';
	static override readonly requires = [FontFamilyEditing, FontFamilyUI];
}
