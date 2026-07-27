#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * macOS-safe install wrapper: first attempt may fail when pnpm links
 * `.claude/` paths from polluted npm tarballs; strip store manifests, retry.
 *
 * Forwards all CLI args to `pnpm install` (e.g. `--frozen-lockfile`).
 */

import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const extraArgs = process.argv.slice(2);

function pnpmInstall() {
	return spawnSync('pnpm', ['install', ...extraArgs], { cwd: ROOT, stdio: 'inherit' });
}

pnpmInstall();
spawnSync('node', [resolve(__dirname, 'strip-claude-from-store.mjs')], { cwd: ROOT, stdio: 'inherit' });
const final = pnpmInstall();
process.exit(final.status ?? 1);
