// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageAlt from './alt/imagealt.js';
import ImageLink from './link/imagelink.js';
import ImageEditing from './imageediting.js';
import ImageUI from './imageui.js';

/** Convenience plugin loading image editing and toolbar controls. */
export default class Image extends Plugin {
	static override readonly pluginName = 'Image';
	static override readonly requires = [ImageEditing, ImageUI, ImageAlt, ImageLink];
}
