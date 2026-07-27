// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import RevisionHistoryEditing from './revisionhistoryediting.js';
import RevisionHistoryUI from './revisionhistoryui.js';

/** Convenience plugin loading revision snapshots, diff commands, restore flow, and sidebar UI. */
export default class RevisionHistory extends Plugin {
	static override readonly pluginName = 'RevisionHistory';
	static override readonly requires = [RevisionHistoryEditing, RevisionHistoryUI];
}
