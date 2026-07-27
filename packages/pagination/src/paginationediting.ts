// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { DEFAULT_MARGIN, DEFAULT_PAGE_HEIGHT, DEFAULT_PAGE_WIDTH, PAGINATION_COMMAND } from './constants.js';
import PaginationCommand from './paginationcommand.js';
import PaginationController from './paginationcontroller.js';
import { installPaginationStyles } from './paginationstyles.js';

/** Registers pagination command, stylesheet, and layout refresh hooks. */
export default class PaginationEditing extends Plugin {
	static override readonly pluginName = 'PaginationEditing';

	readonly controller: PaginationController;

	constructor(editor: import('@editor-clone/core').Editor) {
		super(editor);
		this.controller = new PaginationController(editor);
	}

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			pagination: {
				pageWidth: DEFAULT_PAGE_WIDTH,
				pageHeight: DEFAULT_PAGE_HEIGHT,
				marginTop: DEFAULT_MARGIN,
				marginBottom: DEFAULT_MARGIN,
				marginLeft: DEFAULT_MARGIN,
				marginRight: DEFAULT_MARGIN,
			},
		});

		installPaginationStyles();
		editor.addCommand(PAGINATION_COMMAND, new PaginationCommand(this.controller));
		this.controller.start();
	}

	override destroy(): void {
		this.controller.destroy();
		super.destroy();
	}
}
