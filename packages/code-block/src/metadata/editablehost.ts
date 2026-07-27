// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';

/** Resolves the mounted editable element when the editor has a DOM UI. */
export function resolveCodeBlockEditableHost(editor: Editor): HTMLElement | null {
	const ui = getEditorUI(editor) as {
		view?: {
			editableView?: { element?: HTMLElement | null };
		};
	} | null;
	const editableElement = ui?.view?.editableView?.element ?? null;
	if (editableElement) return editableElement;

	const viewDocument = editor.editing.view as typeof editor.editing.view & {
		_getRenderer?: () => { _getDomRoot?: () => HTMLElement | null } | null;
	};
	return viewDocument._getRenderer?.()?._getDomRoot?.() ?? null;
}
