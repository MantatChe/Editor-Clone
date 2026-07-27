// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import HorizontalLineEditing from './horizontallineediting.js';
import HorizontalLineUI from './horizontallineui.js';

/** Aggregate horizontal line feature plugin. */
export default class HorizontalLine extends Plugin {
	static override readonly pluginName = 'HorizontalLine';
	static override readonly requires = [HorizontalLineEditing, HorizontalLineUI];
}
