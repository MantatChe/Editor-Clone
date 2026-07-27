// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname);

export default defineConfig({
	resolve: {
		alias: {
			'@editor-clone/typing': resolve(root, '../typing/src/index.ts'),
		},
	},
	test: {
		environment: 'happy-dom',
	},
});
