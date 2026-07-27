// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import CommentsEditing from './commentsediting.js';
import CommentsUI from './commentsui.js';

/** Convenience plugin loading comment editing, data conversion, commands, and sidebar UI. */
export default class Comments extends Plugin {
	static override readonly pluginName = 'Comments';
	static override readonly requires = [CommentsEditing, CommentsUI];
}
