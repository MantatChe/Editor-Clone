// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import BoldEditing from './boldediting.js';
import BoldUI from './boldui.js';

/**
 * Convenience plugin loading {@link BoldEditing} and {@link BoldUI}.
 */
export default class Bold extends Plugin {
	static override readonly pluginName = 'Bold';
	static override readonly requires = [BoldEditing, BoldUI];
}
