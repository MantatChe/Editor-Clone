// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
import { readdirSync, existsSync } from 'node:fs';

const root = resolve(import.meta.dirname);

// Auto-generate aliases for all packages that have src/index.ts
const packagesDir = resolve(root, 'packages');
const alias: Record<string, string> = {};
for (const name of readdirSync(packagesDir)) {
	const indexPath = resolve(packagesDir, name, 'src/index.ts');
	if (existsSync(indexPath)) {
		alias[`@editor-clone/${name}`] = indexPath;
	}
}

export default defineConfig({
	resolve: {
		alias,
		dedupe: Object.keys(alias),
	},
	test: {
		environment: 'happy-dom',
		include: ['packages/*/tests/**/*.test.ts'],
		passWithNoTests: true,
		fileParallelism: true,
	},
});
