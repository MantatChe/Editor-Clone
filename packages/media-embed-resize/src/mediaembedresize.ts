// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MediaEmbedResizeEditing from './mediaembedresizeediting.js';

/** Convenience plugin loading media embed resize editing behavior. */
export default class MediaEmbedResize extends Plugin {
	static override readonly pluginName = 'MediaEmbedResize';
	static override readonly requires = [MediaEmbedResizeEditing];
}
