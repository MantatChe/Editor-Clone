// SPDX-License-Identifier: MIT
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

function workspaceSourceAliases(): Record<string, string> {
	const packagesDir = resolve(__dirname, '..');
	const aliases: Record<string, string> = {};
	for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const packageJsonPath = resolve(packagesDir, entry.name, 'package.json');
		const sourceIndexPath = resolve(packagesDir, entry.name, 'src/index.ts');
		if (!existsSync(packageJsonPath) || !existsSync(sourceIndexPath)) continue;
		const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as { readonly name?: string };
		if (packageJson.name?.startsWith('@editor-clone/')) {
			aliases[packageJson.name] = sourceIndexPath;
		}
	}
	return aliases;
}

export default defineConfig({
	resolve: {
		alias: workspaceSourceAliases(),
	},
	test: {
		environment: 'happy-dom',
		passWithNoTests: true,
		coverage: {
			provider: 'v8',
			reporter: ['text', 'html', 'json-summary'],
			include: ['src/**/*.ts'],
			exclude: ['src/**/*.types.ts', 'src/**/index.ts'],
		},
	},
});
