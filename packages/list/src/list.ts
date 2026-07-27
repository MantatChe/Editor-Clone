// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import DefinitionListEditing from './definitionlistediting.js';
import ListEditing from './listediting.js';
import ListUI from './listui.js';

/** Aggregate basic list feature plugin. */
export default class List extends Plugin {
	static override readonly pluginName = 'List';
	static override readonly requires = [ListEditing, DefinitionListEditing, ListUI];
}
