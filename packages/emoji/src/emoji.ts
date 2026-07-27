// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import EmojiEditing from './emojiediting.js';
import EmojiUI from './emojui.js';

/** Convenience plugin loading emoji editing and UI. */
export default class Emoji extends Plugin {
	static override readonly pluginName = 'Emoji';
	static override readonly requires = [EmojiEditing, EmojiUI];
}
