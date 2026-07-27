#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Scaffolds a new package under packages/<name>/ with the standard layout:
 *   package.json, tsconfig.json, tsup.config.ts, vitest.config.ts,
 *   src/index.ts, README.md
 *
 * Usage:
 *   pnpm exec node tools/scripts/create-package.mjs <name>
 */

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');

const SPDX = '// SPDX-License-Identifier: MIT';

function fail(msg) {
	console.error(msg);
	process.exit(1);
}

function writeJsonOnce(path, obj) {
	if (existsSync(path)) {
		console.log(`  exists  ${path}`);
		return;
	}
	writeFileSync(path, JSON.stringify(obj, null, 2) + '\n');
	console.log(`  wrote   ${path}`);
}

function writeTextOnce(path, text) {
	if (existsSync(path)) {
		console.log(`  exists  ${path}`);
		return;
	}
	writeFileSync(path, text);
	console.log(`  wrote   ${path}`);
}

function main() {
	const name = process.argv[2];
	if (!name) fail('Usage: pnpm exec node tools/scripts/create-package.mjs <package-name>');
	if (!/^[a-z][a-z0-9-]*$/.test(name)) fail('Package name must be kebab-case ASCII.');

	const dir = resolve(ROOT, 'packages', name);
	if (existsSync(dir)) fail(`packages/${name} already exists.`);
	mkdirSync(resolve(dir, 'src'), { recursive: true });
	mkdirSync(resolve(dir, 'tests'), { recursive: true });

	writeJsonOnce(resolve(dir, 'package.json'), {
		name: `@editor-clone/${name}`,
		version: '0.0.0',
		license: 'MIT',
		description: `@editor-clone/${name} package`,
		type: 'module',
		main: './dist/index.cjs',
		module: './dist/index.js',
		types: './dist/index.d.ts',
		exports: {
			'.': {
				types: './dist/index.d.ts',
				import: './dist/index.js',
				require: './dist/index.cjs',
			},
		},
		files: ['dist', 'README.md'],
		engines: { node: '>=22' },
		publishConfig: { access: 'public', provenance: true },
		scripts: {
			build: 'tsup',
			typecheck: 'tsc --noEmit',
			test: 'vitest run',
			'test:watch': 'vitest',
			'test:coverage': 'vitest run --coverage',
		},
		devDependencies: {},
	});

	writeJsonOnce(resolve(dir, 'tsconfig.json'), {
		extends: '../../tsconfig.base.json',
		compilerOptions: {
			rootDir: 'src',
			outDir: 'dist',
		},
		include: ['src/**/*'],
	});

	writeTextOnce(
		resolve(dir, 'tsup.config.ts'),
		`${SPDX}
import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/index.ts'],
	format: ['esm', 'cjs'],
	dts: true,
	sourcemap: true,
	clean: true,
	treeshake: true,
	target: 'es2022',
});
`,
	);

	writeTextOnce(
		resolve(dir, 'vitest.config.ts'),
		`${SPDX}
import { defineConfig } from 'vitest/config';

export default defineConfig({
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
`,
	);

	writeTextOnce(
		resolve(dir, 'src/index.ts'),
		`${SPDX}

export const __PACKAGE__ = '@editor-clone/${name}';
`,
	);

	writeTextOnce(
		resolve(dir, 'README.md'),
		`# @editor-clone/${name}

Part of the Editor Clone project. See the repo root \`README.md\`.

License: MIT.
`,
	);

	console.log(`\nDone. packages/${name}/ scaffolded.`);
}

main();
