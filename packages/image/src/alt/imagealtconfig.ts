// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

export interface ImageAltConfig {
	readonly warnOnMissing: boolean;
}

const DEFAULT_CONFIG: ImageAltConfig = {
	warnOnMissing: false,
};

export function readImageAltConfig(editor: Editor): ImageAltConfig {
	const raw = editor.config.get('image.alt') as Partial<ImageAltConfig> | undefined;
	return {
		warnOnMissing: raw?.warnOnMissing === true,
	};
}

export { DEFAULT_CONFIG as DEFAULT_IMAGE_ALT_CONFIG };
