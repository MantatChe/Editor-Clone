// SPDX-License-Identifier: MIT
import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readdirSync } from 'node:fs';

const root = resolve(import.meta.dirname, '../..');
const packagesRoot = resolve(root, 'packages');
const disableE2eHmr = process.env.EDITOR_CLONE_E2E_DISABLE_HMR === '1';

function editorClonePackageAliases(): Record<string, string> {
	const packageAliases = Object.fromEntries(
		readdirSync(packagesRoot, { withFileTypes: true })
			.filter(entry => entry.isDirectory())
			.map(entry => [`@editor-clone/${entry.name}`, resolve(packagesRoot, entry.name, 'src/index.ts')]),
	);
	return {
		'@editor-clone/builder-preview/classic': resolve(packagesRoot, 'builder-preview/src/classic-adapter.ts'),
		'@editor-clone/classic-editor/runtime': resolve(packagesRoot, 'classic-editor/src/runtime.ts'),
		'@editor-clone/classic-editor/developerplugins': resolve(packagesRoot, 'classic-editor/src/developerplugins.ts'),
		'@editor-clone/classic-editor/plugins': resolve(packagesRoot, 'classic-editor/src/plugins.ts'),
		'@editor-clone/classic-editor/developerconfig': resolve(packagesRoot, 'classic-editor/src/developerconfig.ts'),
		'@editor-clone/classic-editor/defaulttoolbar': resolve(packagesRoot, 'classic-editor/src/defaulttoolbar.ts'),
		'@editor-clone/source-editing/sourceediting': resolve(packagesRoot, 'source-editing/src/sourceediting.ts'),
		...packageAliases,
	};
}

export default defineConfig({
	root: '.',
	resolve: {
		alias: editorClonePackageAliases(),
	},
	server: {
		port: 4173,
		strictPort: false,
		hmr: disableE2eHmr ? false : undefined,
	},
});
