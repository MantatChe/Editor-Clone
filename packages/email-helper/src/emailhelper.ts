// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import EmailHelperEditing from './emailhelperediting.js';
import EmailHelperUI from './emailhelperui.js';

/** Convenience plugin loading P12-S04 email-helper editing and UI. */
export default class EmailHelper extends Plugin {
	static override readonly pluginName = 'EmailHelper';
	static override readonly requires = [EmailHelperEditing, EmailHelperUI];
}
