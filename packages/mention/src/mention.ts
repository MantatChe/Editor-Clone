// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MentionEditing from './mentionediting.js';

/** Convenience plugin loading mention editing and async feed UI. */
export default class Mention extends Plugin {
	static override readonly pluginName = 'Mention';
	static override readonly requires = [MentionEditing];
}
