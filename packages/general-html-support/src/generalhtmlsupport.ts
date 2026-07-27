// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import GeneralHtmlSupportEditing from './generalhtmlsupportediting.js';

/** Convenience plugin loading General HTML Support editing features. */
export default class GeneralHtmlSupport extends Plugin {
	static override readonly pluginName = 'GeneralHtmlSupport';
	static override readonly requires = [GeneralHtmlSupportEditing];
}
