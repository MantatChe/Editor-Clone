// SPDX-License-Identifier: MIT
import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/index.ts', 'src/sourceediting.ts'],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	target: 'es2022',
	external: [
		'@editor-clone/utils',
		'@editor-clone/core',
		'@editor-clone/engine',
		'@editor-clone/ui',
		'@editor-clone/paragraph',
		'@codemirror/lang-html',
		'@codemirror/state',
		'@codemirror/view',
	],
});
