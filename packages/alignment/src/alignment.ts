// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AlignmentEditing from './alignmentediting.js';
import AlignmentUI from './alignmentui.js';

/** Aggregate block alignment feature plugin. */
export default class Alignment extends Plugin {
	static override readonly pluginName = 'Alignment';
	static override readonly requires = [AlignmentEditing, AlignmentUI];
}
