// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MentionsEditing from './mentionsediting.js';
import MentionsUI from './mentionsui.js';

/** Convenience plugin loading MentionsEditing and MentionsUI. */
export default class Mentions extends Plugin {
	static override readonly pluginName = 'Mentions';
	static override readonly requires = [MentionsEditing, MentionsUI] as const;
}
