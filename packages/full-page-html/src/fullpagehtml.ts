// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FullPageHtmlEditing from './fullpagehtmlediting.js';

/** Convenience plugin loading full-page HTML getData/setData I/O. */
export default class FullPageHtml extends Plugin {
	static override readonly pluginName = 'FullPageHtml';
	static override readonly requires = [FullPageHtmlEditing];
}
