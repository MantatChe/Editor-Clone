// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageCaptionEditing from './imagecaptionediting.js';
import ImageCaptionUI from './imagecaptionui.js';

/** Convenience plugin loading image caption editing and toolbar controls. */
export default class ImageCaption extends Plugin {
	static override readonly pluginName = 'ImageCaption';
	static override readonly requires = [ImageCaptionEditing, ImageCaptionUI];
}
