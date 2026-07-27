// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MediaEmbedEditing from './mediaembedediting.js';
import MediaEmbedUI from './mediaembedui.js';
import MediaEmbedStyle from './style/mediaembedstyle.js';
import AudioEmbed from './audio/audioembed.js';

/** Convenience plugin loading media embed editing and UI. */
export default class MediaEmbed extends Plugin {
	static override readonly pluginName = 'MediaEmbed';
	static override readonly requires = [MediaEmbedEditing, MediaEmbedUI, MediaEmbedStyle, AudioEmbed];
}
