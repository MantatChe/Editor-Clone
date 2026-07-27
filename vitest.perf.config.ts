// SPDX-License-Identifier: MIT
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const root = resolve(import.meta.dirname);
const packagesRoot = resolve(root, 'packages');

function packageAliases(): Record<string, string> {
	const aliases: Record<string, string> = {};
	for (const packageName of readdirSync(packagesRoot)) {
		const entry = resolve(packagesRoot, packageName, 'src/index.ts');
		if (existsSync(entry)) aliases[`@editor-clone/${packageName}`] = entry;
	}
	return aliases;
}

export default defineConfig({
	resolve: {
		alias: packageAliases(),
	},
	test: {
		environment: 'happy-dom',
		include: ['benchmarks/**/*.test.ts'],
		passWithNoTests: false,
		fileParallelism: false,
		pool: 'forks',
		testTimeout: 120_000,
	},
});
