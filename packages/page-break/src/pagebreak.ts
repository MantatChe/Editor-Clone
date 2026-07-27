// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import PageBreakEditing from './pagebreakediting.js';
import PageBreakUI from './pagebreakui.js';

/** Convenience plugin loading page-break editing and UI. */
export default class PageBreak extends Plugin {
	static override readonly pluginName = 'PageBreak';
	static override readonly requires = [PageBreakEditing, PageBreakUI];
}
