// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MarkdownGfmEditing from './markdowngfmediting.js';

/** Convenience plugin loading GFM Markdown getData/setData I/O. */
export default class MarkdownGfm extends Plugin {
	static override readonly pluginName = 'MarkdownGfm';
	static override readonly requires = [MarkdownGfmEditing];
}
