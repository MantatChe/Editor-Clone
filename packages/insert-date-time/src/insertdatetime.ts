// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import InsertDateTimeEditing from './insertdatetimeediting.js';
import InsertDateTimeUI from './insertdatetimeui.js';

/** Convenience plugin loading date/time editing and UI. */
export default class InsertDateTime extends Plugin {
	static override readonly pluginName = 'InsertDateTime';
	static override readonly requires = [InsertDateTimeEditing, InsertDateTimeUI];
}
