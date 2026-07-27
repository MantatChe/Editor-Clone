// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname);

export default defineConfig({
	resolve: {
		alias: {
			'@editor-clone/engine': resolve(root, '../engine/src/index.ts'),
			'@editor-clone/core': resolve(root, '../core/src/index.ts'),
			'@editor-clone/paragraph': resolve(root, '../paragraph/src/index.ts'),
			'@editor-clone/basic-styles': resolve(root, '../basic-styles/src/index.ts'),
			'@editor-clone/code-block': resolve(root, '../code-block/src/index.ts'),
			'@editor-clone/todo-list': resolve(root, '../todo-list/src/index.ts'),
			'@editor-clone/table': resolve(root, '../table/src/index.ts'),
			'@editor-clone/clipboard': resolve(root, '../clipboard/src/index.ts'),
			'@editor-clone/utils': resolve(root, '../utils/src/index.ts'),
		},
	},
	test: {
		environment: 'happy-dom',
		passWithNoTests: true,
	},
});
