// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import HtmlEmbedEditing from './htmlembedediting.js';
import HtmlEmbedUI from './htmlembedui.js';

/** Convenience plugin loading HTML embed editing and UI. */
export default class HtmlEmbed extends Plugin {
	static override readonly pluginName = 'HtmlEmbed';
	static override readonly requires = [HtmlEmbedEditing, HtmlEmbedUI];
}
