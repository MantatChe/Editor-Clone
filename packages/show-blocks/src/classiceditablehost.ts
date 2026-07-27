// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import type { FocusTracker } from '@editor-clone/utils';

export interface ClassicEditableHost {
	readonly editableElement: HTMLElement;
}

/** Resolves the classic editor editable element when the UI is mounted. */
export function resolveClassicEditableHost(editor: Editor): ClassicEditableHost | null {
	const ui = getEditorUI(editor) as {
		view?: {
			editableView?: { element?: HTMLElement | null };
		};
	} | null;
	const editableElement = ui?.view?.editableView?.element ?? null;
	if (!editableElement) return null;
	void (ui as { focusTracker?: FocusTracker }).focusTracker;
	return { editableElement };
}
