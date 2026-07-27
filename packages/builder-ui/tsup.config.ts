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
		'@editor-clone/builder-analysis',
		'@editor-clone/builder-export',
		'@editor-clone/builder-manifest',
		'@editor-clone/builder-resolver',
	],
});
