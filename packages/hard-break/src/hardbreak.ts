// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import HardBreakEditing from './hardbreakediting.js';

/** Convenience plugin loading hard-break editing support. */
export default class HardBreak extends Plugin {
	static override readonly pluginName = 'HardBreak';
	static override readonly requires = [HardBreakEditing];
}
