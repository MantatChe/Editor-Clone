// SPDX-License-Identifier: MIT

import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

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
	resolve: {
		alias: editorClonePackageAliases(),
	},
	test: {
		environment: 'happy-dom',
		include: ['tests/**/*.test.ts'],
	},
});
