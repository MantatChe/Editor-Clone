// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AdmonitionEditing from './admonitionediting.js';
import AdmonitionUI from './admonitionui.js';

/** Full semantic admonition/callout feature. */
export default class Admonition extends Plugin {
	static override readonly pluginName = 'Admonition';
	static override readonly requires = [AdmonitionEditing, AdmonitionUI];
}
