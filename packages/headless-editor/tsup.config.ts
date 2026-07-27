// SPDX-License-Identifier: MIT
import { defineConfig } from 'tsup';

export default defineConfig({
	external: [
		'@editor-clone/basic-styles',
		'@editor-clone/core',
		'@editor-clone/engine',
		'@editor-clone/enter',
		'@editor-clone/paragraph',
		'@editor-clone/typing',
		'@editor-clone/undo',
	],
	entry: ['src/index.ts'],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	target: 'es2022',
});
