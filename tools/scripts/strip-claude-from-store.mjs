#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Strips `.claude/` (and other macOS-protected dotfile paths) from every
 * package manifest in the project-local pnpm store BEFORE pnpm tries to
 * link them into node_modules.
 *
 * Background: several npm packages (nanoid@3.3.12, resolve@1.22.12, ...)
 * were accidentally published containing the maintainer's local
 * `.claude/settings.local.json`. macOS Sequoia's App Management refuses
 * to write any file at a path matching `.claude/settings.local.json`,
 * which crashes `pnpm install` mid-link.
 *
 * pnpm's store layout (`.pnpm-store/v10/index/<hh>/<rest>-<name>@<ver>.json`)
 * lists every file pnpm intends to link. By deleting entries that match
 * the protected patterns BEFORE pnpm reads the index, we make pnpm skip
 * those files entirely. The actual blob in `files/` stays untouched
 * (content-addressed; may be shared with other packages).
 *
 * Usage:
 *   pnpm install || true       # first attempt populates the store
 *   node tools/scripts/strip-claude-from-store.mjs
 *   pnpm install               # second attempt succeeds
 *
 * Or via the convenience wrapper script:
 *   pnpm install-safe
 *
 * The protected-path list mirrors what macOS Sequoia App Management blocks.
 */

import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const STORE_INDEX = resolve(ROOT, '.pnpm-store/v10/index');

const PROTECTED_PREFIXES = ['.claude/', '.cursor/', '.vscode/', '.idea/'];

function walkJsonFiles(dir) {
	const out = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		const st = statSync(full);
		if (st.isDirectory()) out.push(...walkJsonFiles(full));
		else if (st.isFile() && entry.endsWith('.json')) out.push(full);
	}
	return out;
}

function stripManifest(manifestPath) {
	const json = JSON.parse(readFileSync(manifestPath, 'utf8'));
	if (!json.files || typeof json.files !== 'object') return { changed: false };
	const removed = [];
	for (const key of Object.keys(json.files)) {
		if (PROTECTED_PREFIXES.some(p => key.startsWith(p))) {
			delete json.files[key];
			removed.push(key);
		}
	}
	if (removed.length === 0) return { changed: false };
	writeFileSync(manifestPath, JSON.stringify(json, null, 2));
	return { changed: true, removed, pkg: `${json.name}@${json.version}` };
}

function main() {
	let changedCount = 0;
	let totalRemoved = 0;
	try {
		const manifests = walkJsonFiles(STORE_INDEX);
		console.log(`Scanning ${manifests.length} package manifest(s) in ${STORE_INDEX}\n`);
		for (const m of manifests) {
			const result = stripManifest(m);
			if (result.changed) {
				changedCount += 1;
				totalRemoved += result.removed.length;
				console.log(`  ${result.pkg}: removed ${result.removed.length} protected file(s)`);
				for (const r of result.removed) console.log(`     - ${r}`);
			}
		}
	} catch (e) {
		if (e.code === 'ENOENT') {
			console.warn(`Store index not found at ${STORE_INDEX}.`);
			console.warn('Run `pnpm install` once first to populate the store, then re-run this script.');
			process.exit(0);
		}
		throw e;
	}
	console.log(`\nDone. Stripped ${totalRemoved} protected file entries from ${changedCount} package(s).`);
	if (changedCount > 0) console.log('Now re-run `pnpm install` — it should succeed.');
}

main();
