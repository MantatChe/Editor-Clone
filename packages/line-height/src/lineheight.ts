// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import LineHeightEditing from './lineheightediting.js';
import LineHeightUI from './lineheightui.js';

/** Aggregate block line-height feature plugin. */
export default class LineHeight extends Plugin {
	static override readonly pluginName = 'LineHeight';
	static override readonly requires = [LineHeightEditing, LineHeightUI];
}
