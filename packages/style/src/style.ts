// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import StyleEditing from './styleediting.js';
import StyleUI from './styleui.js';

/** Aggregate named style feature plugin. */
export default class Style extends Plugin {
	static override readonly pluginName = 'Style';
	static override readonly requires = [StyleEditing, StyleUI];
}
