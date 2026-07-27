// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import DocumentTitleEditing from './documenttitleediting.js';
import DocumentTitleUI from './documenttitleui.js';

/** Convenience plugin loading document-title editing and UI. */
export default class DocumentTitle extends Plugin {
	static override readonly pluginName = 'DocumentTitle';
	static override readonly requires = [DocumentTitleEditing, DocumentTitleUI];
}
