// SPDX-License-Identifier: MIT
import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/index.ts', 'src/classic-adapter.ts'],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	target: 'es2022',
	external: [
		'@editor-clone/builder-manifest',
		'@editor-clone/builder-resolver',
		'@editor-clone/classic-editor',
		'@editor-clone/headless-editor',
		'@editor-clone/ui',
	],
});
