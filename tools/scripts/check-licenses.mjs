#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Compliance Gate 1: License scanner.
 *
 * Implements the algorithm in docs/legal/LICENSE-POLICY.md §6.1.
 *
 * Hard-fails on:
 *   - Any direct or transitive dependency with a banned license family
 *   - Any package matching the banned-by-name list
 *   - Any source file importing from @reference-editor/* or other banned packages
 *   - Any "// adapted from Editor" / "// from Reference Editor" comments
 *
 * The whitelist data lives in docs/legal/ALLOWED-DEPENDENCIES.yaml.
 */

import { execSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const POLICY_FILE = resolve(ROOT, 'docs/legal/ALLOWED-DEPENDENCIES.yaml');

function fail(msg) {
	console.error(`\nLICENSE GATE FAIL: ${msg}\n`);
	process.exit(1);
}

function pass(msg) {
	console.log(`OK  ${msg}`);
}

function loadPolicy() {
	if (!existsSync(POLICY_FILE)) fail(`Policy file missing: ${POLICY_FILE}`);
	const text = readFileSync(POLICY_FILE, 'utf8');
	return parseYaml(text);
}

function stripOuterParens(expr) {
	let s = expr.trim();
	while (s.startsWith('(') && s.endsWith(')')) {
		s = s.slice(1, -1).trim();
	}
	return s;
}

/** Match a single SPDX identifier against one allowed family entry. */
function tokenMatchesFamily(token, fam) {
	const t = stripOuterParens(token);
	if (t === fam) return true;
	if (fam.endsWith('*')) return t.startsWith(fam.slice(0, -1));
	return false;
}

function splitCompoundLicense(license) {
	const inner = stripOuterParens(license);
	if (/\s+OR\s+/i.test(inner)) {
		return { op: 'OR', tokens: inner.split(/\s+OR\s+/i).map(stripOuterParens) };
	}
	if (/\s+AND\s+/i.test(inner)) {
		return { op: 'AND', tokens: inner.split(/\s+AND\s+/i).map(stripOuterParens) };
	}
	return { op: 'SINGLE', tokens: [inner] };
}

function licenseMatchesAllowedFamilies(license, allowedFamilies) {
	const { op, tokens } = splitCompoundLicense(license);
	const tokenOk = token => allowedFamilies.some(fam => tokenMatchesFamily(token, fam));
	if (op === 'OR') return tokens.some(tokenOk);
	if (op === 'AND') return tokens.every(tokenOk);
	return tokenOk(tokens[0]);
}

function globMatch(pattern, name) {
	if (pattern.endsWith('/*')) {
		const scope = pattern.slice(0, -2);
		return name.startsWith(`${scope}/`);
	}
	if (pattern.endsWith('*')) return name.startsWith(pattern.slice(0, -1));
	return pattern === name;
}

function runLicenseChecker(production) {
	const args = ['license-checker-rseidelsohn', '--excludePrivatePackages', '--json'];
	if (production) args.push('--production');
	const res = spawnSync('pnpm', ['exec', ...args], { cwd: ROOT, encoding: 'utf8' });
	if (res.status !== 0) {
		fail(`license-checker exited with status ${res.status}\n${res.stderr || res.stdout}`);
	}
	try {
		return JSON.parse(res.stdout);
	} catch (e) {
		fail(`Could not parse license-checker output: ${e.message}`);
		return {};
	}
}

function checkDependencies(policy) {
	const allowedFamilies = [...new Set(policy.allowed_license_families)];
	const bannedSubstrings = policy.banned_license_substrings;
	const bannedPackages = policy.banned_packages;
	const whitelistNames = [...new Set(policy.allowed.map(e => e.name))];
	const overrideNames = new Set((policy.per_package_overrides ?? []).map(e => e.name));

	const bannedSubstringsUpper = bannedSubstrings.map(s => s.toUpperCase());

	for (const which of [false, true]) {
		const label = which ? 'production' : 'all (incl. dev)';
		const inventory = runLicenseChecker(which);
		const violations = [];
		const unlisted = [];

		for (const fullKey of Object.keys(inventory)) {
			const meta = inventory[fullKey] ?? {};
			const atIdx = fullKey.lastIndexOf('@');
			const pkgName = fullKey.startsWith('@')
				? fullKey.slice(0, fullKey.indexOf('@', 1))
				: fullKey.slice(0, atIdx);
			const license = String(meta.licenses ?? '');
			const licenseUpper = license.toUpperCase();

			for (const banned of bannedPackages) {
				if (globMatch(banned, pkgName)) {
					violations.push(`BANNED PACKAGE NAME: ${pkgName} (matched pattern ${banned})`);
				}
			}

			// Overrides may bypass license-family checks only — never banned-by-name.
			const hasOverride = overrideNames.has(pkgName);

			if (!hasOverride) {
				for (let i = 0; i < bannedSubstringsUpper.length; i++) {
					if (licenseUpper.includes(bannedSubstringsUpper[i])) {
						violations.push(
							`BANNED LICENSE FAMILY: ${pkgName} (license=${license}, family=${bannedSubstrings[i]})`,
						);
					}
				}
			}

			if (meta.private) continue;

			if (hasOverride) continue;

			if (!licenseMatchesAllowedFamilies(license, allowedFamilies)) {
				violations.push(`UNRECOGNIZED LICENSE: ${pkgName} (license=${license})`);
			}

			if (pkgName.startsWith('@types/') || pkgName.startsWith('@editor-clone/')) continue;
			let matchesWhitelist = false;
			for (const w of whitelistNames) {
				if (globMatch(w, pkgName)) {
					matchesWhitelist = true;
					break;
				}
			}
			if (!matchesWhitelist) unlisted.push(pkgName);
		}

		if (violations.length) {
			console.error(`\n[${label}] LICENSE VIOLATIONS:`);
			for (const v of violations) console.error('  - ' + v);
			fail(`${violations.length} violation(s) in ${label} dependencies`);
		}

		const uniqueUnlisted = [...new Set(unlisted)].sort();
		if (uniqueUnlisted.length) {
			console.error(`\n[${label}] UNLISTED DEPENDENCIES:`);
			for (const u of uniqueUnlisted.slice(0, 40)) console.error('  - ' + u);
			if (uniqueUnlisted.length > 40) console.error(`  ... and ${uniqueUnlisted.length - 40} more`);
			fail(`${uniqueUnlisted.length} dependency/dependencies missing from docs/legal/ALLOWED-DEPENDENCIES.yaml`);
		}
		pass(`License check (${label}): no violations and no unlisted dependencies`);
	}
}

// The scan targets the project's *editor source code*, NOT the compliance
// scripts under tools/ (which legitimately mention the banned package names
// because they exist to detect them).
const SCAN_ROOTS = ['packages/', 'apps/', 'servers/'];

function checkSourceImports() {
	const result = spawnSync(
		'grep',
		[
			'-RlE',
			'--include=*.ts',
			'--include=*.tsx',
			'--include=*.js',
			'--include=*.mjs',
			'--include=*.cjs',
			'--exclude-dir=node_modules',
			'--exclude-dir=dist',
			'--exclude-dir=.turbo',
			'@reference-editor/|from [\'\"]reference-editor|require\\([\'\"]reference-editor',
			...SCAN_ROOTS,
		],
		{ cwd: ROOT, encoding: 'utf8' },
	);

	if (result.stdout && result.stdout.trim()) {
		console.error('\nBANNED IMPORTS DETECTED:');
		console.error(result.stdout);
		fail('Source code imports from @reference-editor/* or reference-editor');
	}
	pass('Source-import scan: no banned imports');
}

function checkComments() {
	const result = spawnSync(
		'grep',
		[
			'-RnEi',
			'--include=*.ts',
			'--include=*.tsx',
			'--include=*.js',
			'--include=*.mjs',
			'--include=*.cjs',
			'--exclude-dir=node_modules',
			'--exclude-dir=dist',
			'--exclude-dir=.turbo',
			'(//|/\\*|^[[:space:]]*\\*)[^\\n]*(from Reference Editor|adapted from Editor|copied from reference-editor)',
			...SCAN_ROOTS,
		],
		{ cwd: ROOT, encoding: 'utf8' },
	);

	if (result.stdout && result.stdout.trim()) {
		console.error('\nSUSPICIOUS COMMENTS DETECTED:');
		console.error(result.stdout);
		fail('Source code comments suggest ReferenceEditor derivation');
	}
	pass('Comment scan: no suspicious markers');
}

function main() {
	console.log('License Gate (LICENSE-POLICY.md §6.1)\n');
	const policy = loadPolicy();
	checkDependencies(policy);
	checkSourceImports();
	checkComments();
	console.log('\nLicense gate: PASS\n');
}

main();
