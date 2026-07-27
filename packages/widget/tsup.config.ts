// SPDX-License-Identifier: MIT
import { defineConfig } from 'tsup';

export default defineConfig({
	target: 'es2022',
	entry: ['src/index.ts'],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	external: ['@editor-clone/utils', '@editor-clone/core', '@editor-clone/engine', '@editor-clone/ui'],
});
