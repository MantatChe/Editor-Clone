// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import DocumentOutlineEditing from './outlineediting.js';
import DocumentOutlineUI from './outlineui.js';

/** Convenience plugin loading document-outline editing and UI. */
export default class DocumentOutline extends Plugin {
	static override readonly pluginName = 'DocumentOutline';
	static override readonly requires = [DocumentOutlineEditing, DocumentOutlineUI];
}
