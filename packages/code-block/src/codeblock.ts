// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import CodeBlockEditing from './codeblockediting.js';
import CodeBlockUI from './codeblockui.js';

/** Aggregate code block feature plugin. */
export default class CodeBlock extends Plugin {
	static override readonly pluginName = 'CodeBlock';
	static override readonly requires = [CodeBlockEditing, CodeBlockUI];
}
