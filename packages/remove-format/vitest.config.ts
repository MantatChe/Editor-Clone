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
			'@editor-clone/font': resolve(root, '../font/src/index.ts'),
			'@editor-clone/color': resolve(root, '../color/src/index.ts'),
			'@editor-clone/highlight': resolve(root, '../highlight/src/index.ts'),
			'@editor-clone/ui': resolve(root, '../ui/src/index.ts'),
			'@editor-clone/utils': resolve(root, '../utils/src/index.ts'),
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
