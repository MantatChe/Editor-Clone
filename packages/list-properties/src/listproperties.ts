// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ListStyleEditing from './liststyleediting.js';
import ListStyleUI from './liststyleui.js';
import ListPropertiesEditing from './listpropertiesediting.js';
import ListPropertiesUI from './listpropertiesui.js';

/** Aggregate list-properties feature plugin. */
export default class ListProperties extends Plugin {
	static override readonly pluginName = 'ListProperties';
	static override readonly requires = [ListStyleEditing, ListPropertiesEditing, ListStyleUI, ListPropertiesUI];
}
