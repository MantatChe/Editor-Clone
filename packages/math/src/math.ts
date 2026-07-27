// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MathEditing from './mathediting.js';
import MathUI from './mathui.js';

/** Convenience plugin loading formula editing and UI. */
export default class Math extends Plugin {
	static override readonly pluginName = 'Math';
	static override readonly requires = [MathEditing, MathUI];
}
