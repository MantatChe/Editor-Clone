// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import CodeEditing from './codeediting.js';
import CodeUI from './codeui.js';

/**
 * Convenience plugin loading {@link CodeEditing} and {@link CodeUI}.
 */
export default class Code extends Plugin {
	static override readonly pluginName = 'Code';
	static override readonly requires = [CodeEditing, CodeUI];
}
