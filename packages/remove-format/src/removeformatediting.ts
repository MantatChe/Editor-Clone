// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import RemoveFormatCommand from './removeformatcommand.js';

/** Registers the `removeFormat` command. */
export default class RemoveFormatEditing extends Plugin {
	static override readonly pluginName = 'RemoveFormatEditing';

	override init(): void {
		this.editor.addCommand('removeFormat', new RemoveFormatCommand());
	}
}
