// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import UndoEditing from './undoediting.js';
import UndoUI from './undoui.js';

export default class Undo extends Plugin {
	static override readonly pluginName = 'Undo';
	static override readonly requires = [UndoEditing, UndoUI];
}
