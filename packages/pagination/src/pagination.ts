// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import PaginationEditing from './paginationediting.js';
import PaginationUI from './paginationui.js';

/** Convenience plugin loading pagination editing and UI. */
export default class Pagination extends Plugin {
	static override readonly pluginName = 'Pagination';
	static override readonly requires = [PaginationEditing, PaginationUI];
}
