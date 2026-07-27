// SPDX-License-Identifier: MIT
import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/index.ts'],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	target: 'es2022',
	external: [
		'@editor-clone/core',
		'@editor-clone/engine',
		'@editor-clone/full-page-html',
		'@editor-clone/heading',
		'@editor-clone/paragraph',
		'@editor-clone/ui',
		'@editor-clone/utils',
	],
});
