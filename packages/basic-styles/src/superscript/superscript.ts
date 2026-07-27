// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import SuperscriptEditing from './superscriptediting.js';
import SuperscriptUI from './superscriptui.js';

/** Convenience plugin loading {@link SuperscriptEditing} and {@link SuperscriptUI}. */
export default class Superscript extends Plugin {
	static override readonly pluginName = 'Superscript';
	static override readonly requires = [SuperscriptEditing, SuperscriptUI];
}
