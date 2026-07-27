// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';

const root = resolve(import.meta.dirname);
const workspaceRoot = resolve(root, '../..');
const packagesRoot = resolve(workspaceRoot, 'packages');
const packageAliases = Object.fromEntries(
	readdirSync(packagesRoot, { withFileTypes: true })
		.filter(entry => entry.isDirectory())
		.map(entry => [entry.name, resolve(packagesRoot, entry.name, 'src/index.ts')] as const)
		.filter(([, indexPath]) => existsSync(indexPath))
		.map(([name, indexPath]) => [`@editor-clone/${name}`, indexPath] as const),
);

export default defineConfig({
	resolve: {
		alias: packageAliases,
		dedupe: Object.keys(packageAliases),
	},
	test: {
		environment: 'happy-dom',
		passWithNoTests: true,
		coverage: {
			provider: 'v8',
			reporter: ['text', 'html', 'json-summary'],
			include: ['src/**/*.ts'],
			exclude: ['src/**/index.ts'],
		},
	},
});
