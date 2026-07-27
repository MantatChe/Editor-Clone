// SPDX-License-Identifier: MIT
import { defineConfig } from 'tsup';

export default defineConfig({
	entry: [
		'src/index.ts',
		'src/runtime.ts',
		'src/developerplugins.ts',
		'src/plugins.ts',
		'src/developerconfig.ts',
		'src/defaulttoolbar.ts',
	],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	target: 'es2022',
	external: ['@editor-clone/utils', '@editor-clone/core', '@editor-clone/engine', '@editor-clone/ui'],
});
