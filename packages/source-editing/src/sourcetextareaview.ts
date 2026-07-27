// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import { SOURCE_EDITING_MONOSPACE_FONT_STACK } from './constants.js';

/** Plain textarea shown while source editing mode is active. */
export default class SourceTextareaView extends View {
	protected override createElement(): HTMLTextAreaElement {
		const textarea = document.createElement('textarea');
		textarea.className = 'ck ck-source-editing-area';
		textarea.setAttribute('spellcheck', 'false');
		textarea.setAttribute('autocorrect', 'off');
		textarea.setAttribute('autocapitalize', 'off');
		textarea.setAttribute('autocomplete', 'off');
		textarea.setAttribute('aria-label', 'Source editing');
		textarea.setAttribute('data-editor-clone-source-editing', 'true');
		textarea.style.setProperty('--ck-font-face-monospace', SOURCE_EDITING_MONOSPACE_FONT_STACK);
		textarea.style.fontFamily = 'var(--ck-font-face-monospace)';
		textarea.style.width = '100%';
		textarea.style.maxWidth = '100%';
		textarea.style.boxSizing = 'border-box';
		textarea.style.whiteSpace = 'pre-wrap';
		textarea.style.overflowWrap = 'anywhere';
		textarea.style.overflowX = 'auto';
		return textarea;
	}
}
