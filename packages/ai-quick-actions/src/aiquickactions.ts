// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AiQuickActionsEditing from './aiquickactionsediting.js';
import AiQuickActionsUI from './aiquickactionsui.js';

/** Convenience plugin loading AI quick-actions editing and UI. */
export default class AiQuickActions extends Plugin {
	static override readonly pluginName = 'AiQuickActions';
	static override readonly requires = [AiQuickActionsEditing, AiQuickActionsUI];
}
