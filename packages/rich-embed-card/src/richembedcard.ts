// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import RichEmbedCardEditing from './richembedcardediting.js';
import RichEmbedCardUI from './richembedcardui.js';

/** Convenience plugin loading rich embed card editing and UI. */
export default class RichEmbedCard extends Plugin {
	static override readonly pluginName = 'RichEmbedCard';
	static override readonly requires = [RichEmbedCardEditing, RichEmbedCardUI];
}
