// SPDX-License-Identifier: MIT
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');

export default defineConfig({
	root: import.meta.dirname,
	resolve: {
		alias: {
			'@editor-clone/react': resolve(root, 'packages/react/src/index.ts'),
			'@editor-clone/headless-editor': resolve(root, 'packages/headless-editor/src/index.ts'),
			'@editor-clone/core': resolve(root, 'packages/core/src/index.ts'),
			'@editor-clone/engine': resolve(root, 'packages/engine/src/index.ts'),
			'@editor-clone/utils': resolve(root, 'packages/utils/src/index.ts'),
			'@editor-clone/paragraph': resolve(root, 'packages/paragraph/src/index.ts'),
			'@editor-clone/basic-styles': resolve(root, 'packages/basic-styles/src/index.ts'),
		},
	},
	server: {
		port: 4291,
		strictPort: true,
	},
});
