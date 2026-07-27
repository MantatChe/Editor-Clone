// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname);

export default defineConfig({
	resolve: {
		alias: {
			'@editor-clone/basic-styles': resolve(root, 'packages/basic-styles/src/index.ts'),
			'@editor-clone/core': resolve(root, 'packages/core/src/index.ts'),
			'@editor-clone/engine': resolve(root, 'packages/engine/src/index.ts'),
			'@editor-clone/enter': resolve(root, 'packages/enter/src/index.ts'),
			'@editor-clone/headless-editor': resolve(root, 'packages/headless-editor/src/index.ts'),
			'@editor-clone/json-data': resolve(root, 'packages/json-data/src/index.ts'),
			'@editor-clone/paragraph': resolve(root, 'packages/paragraph/src/index.ts'),
			'@editor-clone/static-renderer': resolve(root, 'packages/static-renderer/src/index.ts'),
			'@editor-clone/typing': resolve(root, 'packages/typing/src/index.ts'),
			'@editor-clone/undo': resolve(root, 'packages/undo/src/index.ts'),
			'@editor-clone/ui': resolve(root, 'packages/ui/src/index.ts'),
			'@editor-clone/utils': resolve(root, 'packages/utils/src/index.ts'),
		},
	},
	test: {
		environment: 'happy-dom',
		include: ['tests/fuzz/**/*.test.ts'],
		passWithNoTests: false,
		fileParallelism: false,
	},
});
