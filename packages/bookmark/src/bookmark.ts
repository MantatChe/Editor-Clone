// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import BookmarkEditing from './bookmarkediting.js';
import BookmarkUI from './bookmarkui.js';

/** Convenience plugin loading bookmark editing and UI. */
export default class Bookmark extends Plugin {
	static override readonly pluginName = 'Bookmark';
	static override readonly requires = [BookmarkEditing, BookmarkUI];
}
