// SPDX-License-Identifier: MIT

import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname);

export default defineConfig({
	resolve: {
		alias: {
			'@editor-clone/image-style': resolve(root, 'src/index.ts'),
			'@editor-clone/image-resize': resolve(root, '../image-resize/src/index.ts'),
			'@editor-clone/image-caption': resolve(root, '../image-caption/src/index.ts'),
			'@editor-clone/image': resolve(root, '../image/src/index.ts'),
			'@editor-clone/widget': resolve(root, '../widget/src/index.ts'),
			'@editor-clone/engine': resolve(root, '../engine/src/index.ts'),
			'@editor-clone/core': resolve(root, '../core/src/index.ts'),
			'@editor-clone/paragraph': resolve(root, '../paragraph/src/index.ts'),
			'@editor-clone/ui': resolve(root, '../ui/src/index.ts'),
			'@editor-clone/undo': resolve(root, '../undo/src/index.ts'),
		},
	},
	test: {
		environment: 'happy-dom',
		passWithNoTests: true,
	},
});
