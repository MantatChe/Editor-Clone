// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import TableEditing from './tableediting.js';
import TableUI from './tableui.js';

/** Convenience plugin loading table editing and toolbar controls. */
export default class Table extends Plugin {
	static override readonly pluginName = 'Table';
	static override readonly requires = [TableEditing, TableUI];
}
