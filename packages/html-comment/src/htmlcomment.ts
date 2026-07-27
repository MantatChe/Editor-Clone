// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import HtmlCommentEditing from './htmlcommentediting.js';

/** Convenience plugin loading HTML comment preservation. */
export default class HtmlComment extends Plugin {
	static override readonly pluginName = 'HtmlComment';
	static override readonly requires = [HtmlCommentEditing];
}
