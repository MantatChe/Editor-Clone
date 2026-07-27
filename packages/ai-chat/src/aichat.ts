// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AiChatEditing from './aichatediting.js';
import AiChatUI from './aichatui.js';

/** Convenience plugin loading editor-aware AI chat commands and sidebar UI. */
export default class AiChat extends Plugin {
	static override readonly pluginName = 'AiChat';
	static override readonly requires = [AiChatEditing, AiChatUI];
}
