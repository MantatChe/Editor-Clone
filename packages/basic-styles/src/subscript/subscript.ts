// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import SubscriptEditing from './subscriptediting.js';
import SubscriptUI from './subscriptui.js';

/** Convenience plugin loading {@link SubscriptEditing} and {@link SubscriptUI}. */
export default class Subscript extends Plugin {
	static override readonly pluginName = 'Subscript';
	static override readonly requires = [SubscriptEditing, SubscriptUI];
}
