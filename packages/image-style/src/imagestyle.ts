// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageStyleEditing from './imagestyleediting.js';
import ImageStyleUI from './imagestyleui.js';

/** Convenience plugin loading image style editing and toolbar controls. */
export default class ImageStyle extends Plugin {
	static override readonly pluginName = 'ImageStyle';
	static override readonly requires = [ImageStyleEditing, ImageStyleUI];
}
