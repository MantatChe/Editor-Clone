// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import TrackChangesEditing from './trackchangesediting.js';
import TrackChangesUI from './trackchangesui.js';

/** Convenience plugin loading suggestion mode, data conversion, commands, and sidebar UI. */
export default class TrackChanges extends Plugin {
	static override readonly pluginName = 'TrackChanges';
	static override readonly requires = [TrackChangesEditing, TrackChangesUI];
}
