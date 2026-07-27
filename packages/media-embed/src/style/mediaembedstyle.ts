// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MediaEmbedStyleEditing from './mediaembedstyleediting.js';
import MediaEmbedStyleUI from './mediaembedstyleui.js';

/** Convenience plugin loading media embed display preset editing and UI. */
export default class MediaEmbedStyle extends Plugin {
	static override readonly pluginName = 'MediaEmbedStyle';
	static override readonly requires = [MediaEmbedStyleEditing, MediaEmbedStyleUI];
}
