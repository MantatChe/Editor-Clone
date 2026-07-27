// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname);

export default defineConfig({
	resolve: {
		alias: {
			'@editor-clone/classic-editor': resolve(root, 'packages/classic-editor/src/index.ts'),
			'@editor-clone/core': resolve(root, 'packages/core/src/index.ts'),
			'@editor-clone/engine': resolve(root, 'packages/engine/src/index.ts'),
			'@editor-clone/ui': resolve(root, 'packages/ui/src/index.ts'),
			'@editor-clone/utils': resolve(root, 'packages/utils/src/index.ts'),
			'@editor-clone/paragraph': resolve(root, 'packages/paragraph/src/index.ts'),
			'@editor-clone/basic-styles': resolve(root, 'packages/basic-styles/src/index.ts'),
			'@editor-clone/typing': resolve(root, 'packages/typing/src/index.ts'),
			'@editor-clone/undo': resolve(root, 'packages/undo/src/index.ts'),
			'@editor-clone/clipboard': resolve(root, 'packages/clipboard/src/index.ts'),
			'@editor-clone/select-all': resolve(root, 'packages/select-all/src/index.ts'),
			'@editor-clone/enter': resolve(root, 'packages/enter/src/index.ts'),
			'@editor-clone/font': resolve(root, 'packages/font/src/index.ts'),
			'@editor-clone/color': resolve(root, 'packages/color/src/index.ts'),
			'@editor-clone/highlight': resolve(root, 'packages/highlight/src/index.ts'),
			'@editor-clone/remove-format': resolve(root, 'packages/remove-format/src/index.ts'),
			'@editor-clone/autoformat': resolve(root, 'packages/autoformat/src/index.ts'),
			'@editor-clone/auto-text-transform': resolve(root, 'packages/auto-text-transform/src/index.ts'),
			'@editor-clone/find-and-replace': resolve(root, 'packages/find-and-replace/src/index.ts'),
			'@editor-clone/special-characters': resolve(root, 'packages/special-characters/src/index.ts'),
			'@editor-clone/show-blocks': resolve(root, 'packages/show-blocks/src/index.ts'),
			'@editor-clone/emoji': resolve(root, 'packages/emoji/src/index.ts'),
		},
	},
	test: {
		environment: 'happy-dom',
		include: ['tests/schema-regression/**/*.test.ts'],
		passWithNoTests: false,
	},
});
