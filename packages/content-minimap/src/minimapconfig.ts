// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_MINIMAP_PANEL_WIDTH } from './constants.js';

export interface ContentMinimapSettings {
	readonly panelWidth: number;
}

export function readContentMinimapSettings(editor: Editor): ContentMinimapSettings {
	const config = (editor.config.get('contentMinimap') ?? {}) as Partial<ContentMinimapSettings>;
	return {
		panelWidth: config.panelWidth ?? DEFAULT_MINIMAP_PANEL_WIDTH,
	};
}
