// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { DOCUMENT_OUTLINE_COMMAND } from './constants.js';
import DocumentOutlineCommand from './outlinecommand.js';
import DocumentOutlineController from './outlinecontroller.js';
import { installDocumentOutlineStyles } from './outlinestyles.js';

/** Registers the document-outline command, controller, and stylesheet. */
export default class DocumentOutlineEditing extends Plugin {
	static override readonly pluginName = 'DocumentOutlineEditing';

	readonly controller: DocumentOutlineController;

	constructor(editor: import('@editor-clone/core').Editor) {
		super(editor);
		this.controller = new DocumentOutlineController(editor);
	}

	override init(): void {
		this.editor.config.define({ documentOutline: { showEmptyHeadings: false } });
		installDocumentOutlineStyles();
		this.editor.addCommand(DOCUMENT_OUTLINE_COMMAND, new DocumentOutlineCommand(this.controller));
		this.controller.start();
	}

	override destroy(): void {
		this.controller.destroy();
		super.destroy();
	}
}
