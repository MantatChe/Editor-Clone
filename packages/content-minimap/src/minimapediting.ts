// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { CONTENT_MINIMAP_COMMAND } from './constants.js';
import ContentMinimapCommand from './minimapcommand.js';
import ContentMinimapController from './minimapcontroller.js';
import { installContentMinimapStyles } from './minimapstyles.js';

/** Registers the content-minimap command, controller, and stylesheet. */
export default class ContentMinimapEditing extends Plugin {
	static override readonly pluginName = 'ContentMinimapEditing';

	readonly controller: ContentMinimapController;

	constructor(editor: import('@editor-clone/core').Editor) {
		super(editor);
		this.controller = new ContentMinimapController(editor);
	}

	override init(): void {
		installContentMinimapStyles();
		this.editor.addCommand(CONTENT_MINIMAP_COMMAND, new ContentMinimapCommand(this.controller));
		this.controller.start();
	}

	override destroy(): void {
		this.controller.destroy();
		super.destroy();
	}
}
