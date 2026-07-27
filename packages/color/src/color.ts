// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ColorEditing from './colorediting.js';
import ColorUI from './colorui.js';

/** Aggregate P1-S07 foreground/background color feature. */
export default class Color extends Plugin {
	static override readonly pluginName = 'Color';
	static override readonly requires = [ColorEditing, ColorUI];
}
