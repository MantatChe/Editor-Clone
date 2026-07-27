// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ClipboardAccess from './clipboardaccess.js';
import ClipboardUI from './clipboardui.js';
import ClipboardPipeline from './clipboardpipeline.js';
import DragDropPipeline from './dragdrop/dragdroppipeline.js';
import PasteMarkdownEditing from './markdown/pastemarkdownediting.js';

export default class Clipboard extends Plugin {
	static override readonly pluginName = 'Clipboard';
	static override readonly requires = [
		ClipboardPipeline,
		ClipboardAccess,
		ClipboardUI,
		DragDropPipeline,
		PasteMarkdownEditing,
	];
}
