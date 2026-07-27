// SPDX-License-Identifier: MIT

import type { ComponentFactory } from '@editor-clone/ui';

/**
 * Minimal UI host surface used by feature plugins until `ClassicEditor`
 * wires a concrete EditorUI bridge in P0-S12.
 */
export interface EditorUIHost {
	readonly componentFactory: ComponentFactory;
}

export interface EditorWithUI {
	readonly ui: EditorUIHost;
}

export function getEditorUI(editor: object): EditorUIHost | null {
	const candidate = editor as EditorWithUI;
	return candidate.ui ?? null;
}
