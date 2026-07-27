#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Convenience wrapper: launches the Vite dev server pointing at the
 * playground subdirectory for the given slice ID.
 *
 * Usage:
 *   pnpm demo:slice P0-S12
 *
 * Looks up apps/playground/slices/<SLICE_ID>/index.html. Errors clearly
 * if the slice has not yet shipped a demo (most P0 slices won't).
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');

function main() {
	const sliceId = process.argv[2];
	if (!sliceId) {
		console.error('Usage: pnpm demo:slice P<phase>-S<slice>   (e.g. P0-S12)');
		process.exit(1);
	}
	const sliceDir = resolve(ROOT, 'apps/playground/slices', sliceId);
	const entry = resolve(sliceDir, 'index.html');
	if (!existsSync(entry)) {
		console.error(`No demo found for ${sliceId}.`);
		console.error(`Expected: ${entry}`);
		console.error('Most P0 slices do not ship a demo until P0-S12.');
		process.exit(1);
	}
	console.log(`Launching demo for ${sliceId}...\n`);
	const vite = spawn('pnpm', ['exec', 'vite', sliceDir, '--host'], {
		cwd: ROOT,
		stdio: 'inherit',
	});
	vite.on('exit', code => process.exit(code ?? 0));
}

main();
