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
		'@editor-clone/ai-core',
		'@editor-clone/comments',
		'@editor-clone/core',
		'@editor-clone/engine',
		'@editor-clone/paragraph',
		'@editor-clone/track-changes',
		'@editor-clone/ui',
		'@editor-clone/utils',
	],
});
