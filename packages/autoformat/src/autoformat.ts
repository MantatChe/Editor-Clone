// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AutoformatEditing from './autoformatediting.js';

/** Convenience plugin loading markdown-like autoformat triggers. */
export default class Autoformat extends Plugin {
	static override readonly pluginName = 'Autoformat';
	static override readonly requires = [AutoformatEditing];
}
