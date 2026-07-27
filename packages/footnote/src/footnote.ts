// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FootnoteEditing from './footnoteediting.js';
import FootnoteUI from './footnoteui.js';

/** Convenience plugin loading footnote editing and UI. */
export default class Footnote extends Plugin {
	static override readonly pluginName = 'Footnote';
	static override readonly requires = [FootnoteEditing, FootnoteUI];
}
