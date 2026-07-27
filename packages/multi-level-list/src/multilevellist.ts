// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MultiLevelListEditing from './multilevellistediting.js';
import MultiLevelListUI from './multilevellistui.js';

/** Aggregate legal-style multi-level list feature. */
export default class MultiLevelList extends Plugin {
	static override readonly pluginName = 'MultiLevelList';
	static override readonly requires = [MultiLevelListEditing, MultiLevelListUI];
}
