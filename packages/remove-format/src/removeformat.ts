// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import RemoveFormatEditing from './removeformatediting.js';
import RemoveFormatUI from './removeformatui.js';

/** Convenience plugin loading remove-format editing and UI. */
export default class RemoveFormat extends Plugin {
	static override readonly pluginName = 'RemoveFormat';
	static override readonly requires = [RemoveFormatEditing, RemoveFormatUI];
}
