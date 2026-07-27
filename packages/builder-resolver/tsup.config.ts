// SPDX-License-Identifier: MIT
import { defineConfig } from 'tsup';

export default defineConfig({
	external: ['@editor-clone/builder-manifest'],
	entry: ['src/index.ts'],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	target: 'es2022',
});
