// SPDX-License-Identifier: MIT
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = resolve(import.meta.dirname, '../..');
const packagesRoot = resolve(root, 'packages');

function editorClonePackageAliases(): Record<string, string> {
	const packageAliases = Object.fromEntries(
		readdirSync(packagesRoot, { withFileTypes: true })
			.filter(entry => entry.isDirectory())
			.map(entry => [`@editor-clone/${entry.name}`, resolve(packagesRoot, entry.name, 'src/index.ts')]),
	);
	return {
		'@editor-clone/builder-preview/classic': resolve(packagesRoot, 'builder-preview/src/classic-adapter.ts'),
		...packageAliases,
	};
}

export default defineConfig({
	root: '.',
	resolve: {
		alias: editorClonePackageAliases(),
	},
	server: {
		host: '127.0.0.1',
		port: 4391,
		strictPort: false,
	},
	build: {
		// The live preview lazy-loads the Classic editor plus feature plugins as one sandbox chunk.
		chunkSizeWarningLimit: 1200,
	},
	test: {
		environment: 'happy-dom',
	},
});
