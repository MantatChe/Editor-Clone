// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import DetailsEditing from './detailsediting.js';
import DetailsUI from './detailsui.js';

/** Full semantic details/collapsible-section feature. */
export default class Details extends Plugin {
	static override readonly pluginName = 'Details';
	static override readonly requires = [DetailsEditing, DetailsUI];
}
