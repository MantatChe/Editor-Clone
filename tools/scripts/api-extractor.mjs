#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Runs @microsoft/api-extractor across every workspace package/server that has an
 * `api-extractor.json` config.
 *
 * At P0-S01 no package has source code yet, so this script is a graceful
 * no-op: it lists configs (if any) and exits 0. From P0-S02 onward each
 * package lands its own config + initial snapshot.
 */

import { execSync } from 'node:child_process';
import { readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const API_CONFIG_ROOTS = [resolve(ROOT, 'packages'), resolve(ROOT, 'servers')];

function findConfigs() {
	const configs = [];
	for (const rootDir of API_CONFIG_ROOTS) {
		if (!existsSync(rootDir)) continue;
		for (const entry of readdirSync(rootDir)) {
			const pkgDir = join(rootDir, entry);
			if (!statSync(pkgDir).isDirectory()) continue;
			const cfg = join(pkgDir, 'api-extractor.json');
			if (existsSync(cfg)) configs.push({ pkg: entry, pkgDir, cfg });
		}
	}
	return configs;
}

function main() {
	console.log('API Extractor Gate (PROMPT-MANUAL.md §7.1)\n');
	const configs = findConfigs();
	if (configs.length === 0) {
		console.log('No api-extractor.json files found in any workspace package/server yet (expected pre-P0-S02).');
		console.log('Skipping. PR is mergeable if other gates pass.\n');
		process.exit(0);
	}
	let failed = 0;
	for (const { pkg, pkgDir, cfg } of configs) {
		const entryDts = join(pkgDir, 'dist', 'index.d.ts');
		if (!existsSync(entryDts)) {
			console.error(`  FAIL ${pkg}: dist/index.d.ts missing; run pnpm build before the API gate\n`);
			failed++;
			continue;
		}
		console.log(`Running api-extractor on ${pkg}...`);
		try {
			execSync(`pnpm exec api-extractor run --local --verbose --config "${cfg}"`, {
				cwd: ROOT,
				stdio: 'inherit',
			});
			console.log(`  OK  ${pkg}\n`);
		} catch (e) {
			console.error(`  FAIL ${pkg}: ${e.message}`);
			failed++;
		}
	}
	if (failed > 0) {
		console.error(`\nAPI Extractor: ${failed} package(s) failed.\n`);
		process.exit(1);
	}
	console.log('\nAPI Extractor gate: PASS\n');
}

main();
