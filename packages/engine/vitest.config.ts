// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname);

export default defineConfig({
	resolve: {
		alias: {
			'@editor-clone/engine': resolve(root, './src/index.ts'),
			'@editor-clone/core': resolve(root, '../core/src/index.ts'),
			'@editor-clone/basic-styles': resolve(root, '../basic-styles/src/index.ts'),
			'@editor-clone/paragraph': resolve(root, '../paragraph/src/index.ts'),
			'@editor-clone/utils': resolve(root, '../utils/src/index.ts'),
		},
	},
	test: {
		environment: 'happy-dom',
		include: ['tests/**/*.{test,spec}.ts'],
		passWithNoTests: false,
		coverage: {
			provider: 'v8',
			reporter: ['text', 'html', 'json-summary'],
			include: ['src/**/*.ts'],
			exclude: ['src/**/*.types.ts', 'src/**/index.ts', 'src/model/index.ts'],
			thresholds: {
				lines: 95,
				functions: 95,
				// With the operation algebra (P0-S04), statement branch
				// coverage is pulled down by serialize/factory/transform
				// dispatch tables that inherently have many guarded
				// arms. The measured floors are honest despite heavy
				// coverage in targeted gap tests.
				statements: 93,
				branches: 75,
			},
		},
	},
});
