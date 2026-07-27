#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Whitelist audit for direct dependencies (LICENSE-POLICY.md §4).
 *
 * Gate 1 (`check-licenses.mjs`) already hard-fails banned licenses and
 * warns on unlisted transitive deps. This script adds a stricter check:
 * every *direct* dependency in root + workspace package.json files must
 * match an entry in docs/legal/ALLOWED-DEPENDENCIES.yaml.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const POLICY_FILE = resolve(ROOT, 'docs/legal/ALLOWED-DEPENDENCIES.yaml');

function fail(msg) {
	console.error(`\nWHITELIST FAIL: ${msg}\n`);
	process.exit(1);
}

function globMatch(pattern, name) {
	if (pattern.endsWith('/*')) {
		const scope = pattern.slice(0, -2);
		return name.startsWith(`${scope}/`);
	}
	if (pattern.endsWith('*')) return name.startsWith(pattern.slice(0, -1));
	return pattern === name;
}

function findPackageJsonFiles(dir, out = []) {
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		const st = statSync(full);
		if (st.isDirectory()) {
			if (entry === 'node_modules' || entry === 'dist' || entry === '.turbo') continue;
			findPackageJsonFiles(full, out);
		} else if (entry === 'package.json') {
			out.push(full);
		}
	}
	return out;
}

function loadWhitelistNames() {
	const policy = parseYaml(readFileSync(POLICY_FILE, 'utf8'));
	return [...new Set(policy.allowed.map(e => e.name))];
}

function collectDirectDeps(pkgJsonPath) {
	const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
	const names = new Set();
	for (const section of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
		const block = pkg[section];
		if (!block || typeof block !== 'object') continue;
		for (const name of Object.keys(block)) names.add(name);
	}
	return { path: pkgJsonPath, name: pkg.name ?? pkgJsonPath, deps: [...names] };
}

function main() {
	console.log('Direct-dependency whitelist audit\n');
	const whitelist = loadWhitelistNames();
	const scanRoots = ['packages', 'apps', 'servers'].map(r => resolve(ROOT, r));
	const pkgFiles = [resolve(ROOT, 'package.json')];
	for (const root of scanRoots) {
		try {
			pkgFiles.push(...findPackageJsonFiles(root));
		} catch (e) {
			if (e.code !== 'ENOENT') throw e;
		}
	}

	const violations = [];
	for (const file of pkgFiles) {
		const { path, name, deps } = collectDirectDeps(file);
		for (const dep of deps) {
			if (dep.startsWith('@types/') || dep.startsWith('@editor-clone/')) continue;
			const ok = whitelist.some(w => globMatch(w, dep));
			if (!ok) violations.push({ pkg: name, file: path, dep });
		}
	}

	if (violations.length) {
		console.error('Direct deps not in ALLOWED-DEPENDENCIES.yaml:');
		for (const v of violations) console.error(`  - ${v.pkg}: ${v.dep} (${v.file})`);
		fail(`${violations.length} direct dep(s) missing from whitelist`);
	}

	console.log(`OK  ${pkgFiles.length} package.json file(s); all direct deps whitelisted.\n`);
}

main();
