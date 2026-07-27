// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageResizeEditing from './imageresizeediting.js';

/** Convenience plugin loading image resize editing behavior. */
export default class ImageResize extends Plugin {
	static override readonly pluginName = 'ImageResize';
	static override readonly requires = [ImageResizeEditing];
}
