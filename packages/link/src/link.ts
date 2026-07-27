// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import LinkEditing from './linkediting.js';
import LinkUI from './linkui.js';
import AutoLink from './autolink/autolink.js';

/** Convenience plugin loading link editing, UI, and autolink. */
export default class Link extends Plugin {
	static override readonly pluginName = 'Link';
	static override readonly requires = [LinkEditing, LinkUI, AutoLink];
}
