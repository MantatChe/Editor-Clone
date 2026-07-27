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
			'@editor-clone/typing': resolve(root, '../typing/src/index.ts'),
			'@editor-clone/utils': resolve(root, '../utils/src/index.ts'),
			'@editor-clone/basic-styles': resolve(root, '../basic-styles/src/index.ts'),
			'@editor-clone/code-block': resolve(root, '../code-block/src/index.ts'),
			'@editor-clone/heading': resolve(root, '../heading/src/index.ts'),
			'@editor-clone/todo-list': resolve(root, '../todo-list/src/index.ts'),
			'@editor-clone/widget': resolve(root, '../widget/src/index.ts'),
			'@editor-clone/link': resolve(root, '../link/src/index.ts'),
			'@editor-clone/list': resolve(root, '../list/src/index.ts'),
			'@editor-clone/table': resolve(root, '../table/src/index.ts'),
			'@editor-clone/image': resolve(root, '../image/src/index.ts'),
			'@editor-clone/hard-break': resolve(root, '../hard-break/src/index.ts'),
			'@editor-clone/undo': resolve(root, '../undo/src/index.ts'),
			'@editor-clone/ui': resolve(root, '../ui/src/index.ts'),
		},
	},
	test: {
		environment: 'happy-dom',
		passWithNoTests: true,
		coverage: {
			provider: 'v8',
			reporter: ['text', 'html', 'json-summary'],
			include: ['src/**/*.ts'],
			exclude: ['src/**/index.ts'],
		},
	},
});
