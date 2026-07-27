// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import type { FocusTracker } from '@editor-clone/utils';

export interface ClassicEditableHost {
	readonly editableElement: HTMLElement;
	readonly mainElement: HTMLElement;
	readonly focusTracker: FocusTracker;
}

/** Resolves the classic editor editable host when the UI is mounted. */
export function resolveClassicEditableHost(editor: Editor): ClassicEditableHost | null {
	const ui = getEditorUI(editor) as {
		focusTracker?: FocusTracker;
		view?: {
			editableView?: { element?: HTMLElement | null };
		};
	} | null;
	const editableElement = ui?.view?.editableView?.element ?? null;
	const focusTracker = ui?.focusTracker;
	if (!editableElement || !focusTracker) return null;

	const mainElement = editableElement.parentElement;
	if (!mainElement) return null;

	return { editableElement, mainElement, focusTracker };
}
