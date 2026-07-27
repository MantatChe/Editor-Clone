// SPDX-License-Identifier: MIT

import { html } from '@codemirror/lang-html';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { SOURCE_EDITING_MONOSPACE_FONT_STACK } from '../constants.js';

/** Mounts a CodeMirror HTML editor inside the given parent element. */
export function createCodeMirrorView(parent: HTMLElement, doc: string): EditorView {
	return new EditorView({
		state: EditorState.create({
			doc,
			extensions: [
				html(),
				EditorView.lineWrapping,
				EditorView.theme({
					'&': {
						'--ck-font-face-monospace': SOURCE_EDITING_MONOSPACE_FONT_STACK,
						fontFamily: 'var(--ck-font-face-monospace)',
						fontSize: '13px',
						height: '100%',
					},
					'.cm-scroller': {
						overflow: 'auto',
					},
					'.cm-content': {
						minHeight: '240px',
					},
				}),
			],
		}),
		parent,
	});
}
