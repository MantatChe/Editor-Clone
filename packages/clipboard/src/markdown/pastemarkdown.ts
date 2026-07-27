// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import PasteMarkdownEditing from './pastemarkdownediting.js';

/** Convenience plugin loading experimental Markdown paste handling. */
export default class PasteMarkdown extends Plugin {
	static override readonly pluginName = 'PasteMarkdown';
	static override readonly requires = [PasteMarkdownEditing];
}
