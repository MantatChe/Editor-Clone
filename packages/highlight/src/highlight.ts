// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import HighlightEditing from './highlightediting.js';
import HighlightUI from './highlightui.js';

/** Named highlight feature plugin. */
export default class Highlight extends Plugin {
	static override readonly pluginName = 'Highlight';
	static override readonly requires = [HighlightEditing, HighlightUI];
}
