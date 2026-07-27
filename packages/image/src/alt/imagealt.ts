// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageAltEditing from './imagealtediting.js';
import ImageAltUI from './imagealtui.js';

/** Convenience plugin loading image alt editing and toolbar dialog. */
export default class ImageAlt extends Plugin {
	static override readonly pluginName = 'ImageAlt';
	static override readonly requires = [ImageAltEditing, ImageAltUI];
}
