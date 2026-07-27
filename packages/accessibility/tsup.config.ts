import { defineConfig } from 'tsup';

export default defineConfig({
	sourcemap: true,
	clean: true,
	dts: true,
	entry: ['src/index.ts'],
	format: ['esm', 'cjs'],
	target: 'es2022',
});
