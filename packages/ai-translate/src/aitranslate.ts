// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AiTranslateEditing from './aitranslateediting.js';

/** Convenience plugin loading AI translation commands and track-changes previews. */
export default class AiTranslate extends Plugin {
	static override readonly pluginName = 'AiTranslate';
	static override readonly requires = [AiTranslateEditing];
}
