// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import TableOfContentsEditing from './tableofcontentsediting.js';
import TableOfContentsUI from './tableofcontentsui.js';

/** Convenience plugin loading table-of-contents editing and UI. */
export default class TableOfContents extends Plugin {
	static override readonly pluginName = 'TableOfContents';
	static override readonly requires = [TableOfContentsEditing, TableOfContentsUI];
}
