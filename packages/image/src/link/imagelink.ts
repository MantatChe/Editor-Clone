// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageLinkEditing from './imagelinkediting.js';
import ImageLinkUI from './imagelinkui.js';

/** Convenience plugin loading block image link editing and balloon UI. */
export default class ImageLink extends Plugin {
	static override readonly pluginName = 'ImageLink';
	static override readonly requires = [ImageLinkEditing, ImageLinkUI];
}
