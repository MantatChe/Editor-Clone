// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AudioEmbedEditing from './audioembedediting.js';
import AudioEmbedUI from './audioembedui.js';

/** Convenience plugin loading audio embed editing and UI. */
export default class AudioEmbed extends Plugin {
	static override readonly pluginName = 'AudioEmbed';
	static override readonly requires = [AudioEmbedEditing, AudioEmbedUI];
}
