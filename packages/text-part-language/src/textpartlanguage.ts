// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import TextPartLanguageEditing from './textpartlanguageediting.js';
import TextPartLanguageUI from './textpartlanguageui.js';
import BlockDirectionEditing from './blockdirectionediting.js';
import BlockDirectionUI from './blockdirectionui.js';

/** Aggregate P12-S01 text part language feature plugin. */
export default class TextPartLanguage extends Plugin {
	static override readonly pluginName = 'TextPartLanguage';
	static override readonly requires = [
		TextPartLanguageEditing,
		TextPartLanguageUI,
		BlockDirectionEditing,
		BlockDirectionUI,
	];
}
