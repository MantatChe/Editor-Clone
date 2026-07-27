// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import BlockQuoteEditing from './blockquoteediting.js';
import BlockQuoteUI from './blockquoteui.js';

/** Aggregate block quote feature plugin. */
export default class BlockQuote extends Plugin {
	static override readonly pluginName = 'BlockQuote';
	static override readonly requires = [BlockQuoteEditing, BlockQuoteUI];
}
