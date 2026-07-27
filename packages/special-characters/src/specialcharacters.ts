// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import SpecialCharactersEditing from './specialcharactersediting.js';
import SpecialCharactersUI from './specialcharactersui.js';

/** Convenience plugin loading special characters editing and UI. */
export default class SpecialCharacters extends Plugin {
	static override readonly pluginName = 'SpecialCharacters';
	static override readonly requires = [SpecialCharactersEditing, SpecialCharactersUI];
}
