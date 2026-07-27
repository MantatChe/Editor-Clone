// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import FontEditing from './fontediting.js';
import FontUI from './fontui.js';

/** Aggregate P1-S06 font feature. */
export default class Font extends Plugin {
	static override readonly pluginName = 'Font';
	static override readonly requires = [FontEditing, FontUI];
}
