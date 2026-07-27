// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import InvisibleCharactersEditing from './invisiblecharactersediting.js';
import InvisibleCharactersUI from './invisiblecharactersui.js';

/** Convenience plugin loading invisible-characters editing and UI. */
export default class InvisibleCharacters extends Plugin {
	static override readonly pluginName = 'InvisibleCharacters';
	static override readonly requires = [InvisibleCharactersEditing, InvisibleCharactersUI];
}
