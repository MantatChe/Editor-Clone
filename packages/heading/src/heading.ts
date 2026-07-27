// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import HeadingEditing from './headingediting.js';
import HeadingUI from './headingui.js';

/** Aggregate heading feature plugin. */
export default class Heading extends Plugin {
	static override readonly pluginName = 'Heading';
	static override readonly requires = [HeadingEditing, HeadingUI];
}
