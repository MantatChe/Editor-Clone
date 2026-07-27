#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Compliance Gate 2: Two-tier token-similarity scan against the ReferenceEditor reference corpus.
 *
 * Implements docs/legal/LICENSE-POLICY.md §6.2 (the two-tier policy):
 *   - Tier A: general source code, 15% threshold
 *   - Tier B: curated core-algorithm files (OT, Differ, Schema, Conversion, ...), 8% threshold
 *
 * Reads scope/threshold config from docs/legal/ALLOWED-DEPENDENCIES.yaml so the policy
 * and the implementation never drift.
 *
 * The ReferenceEditor corpus is a SHA-pinned source dump kept ONLY on a dedicated compliance
 * machine (NEVER inside this repo). Local developers usually do not have it; we warn
 * and exit 0 in that case. CI runs on the compliance-machine self-hosted runner where
 * the corpus is mounted.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const POLICY_FILE = resolve(ROOT, 'docs/legal/ALLOWED-DEPENDENCIES.yaml');
const REPORTS_DIR = resolve(ROOT, 'reports/jscpd');
const MIN_TOKENS = 50;

function ok(msg) {
	console.log(`OK  ${msg}`);
}
function fail(msg) {
	console.error(`\nSIMILARITY GATE FAIL: ${msg}\n`);
	process.exit(1);
}

function loadPolicy() {
	if (!existsSync(POLICY_FILE)) fail(`Policy file missing: ${POLICY_FILE}`);
	return parseYaml(readFileSync(POLICY_FILE, 'utf8'));
}

function ensureDir(p) {
	if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

function checkCorpus() {
	const corpus = process.env.ReferenceEditor_CORPUS_PATH;
	console.log('Similarity Gate (LICENSE-POLICY.md §6.2)\n');
	if (!corpus) {
		if (mustEnforceSimilarityGate()) {
			fail(
				'ReferenceEditor_CORPUS_PATH is required in CI/release/protected-branch runs. ' +
					'Run on the compliance machine with the pinned corpus mounted.',
			);
		}
		console.warn(
			'WARN: ReferenceEditor_CORPUS_PATH environment variable is not set.\n' +
				'      Skipping similarity check for a local developer run only.\n' +
				'      CI/release/protected-branch runs fail closed unless the corpus is mounted.\n',
		);
		ok('Local skip permitted by policy §6.2');
		console.log('\nSimilarity gate: PASS (skipped)\n');
		return null;
	}
	if (!existsSync(corpus)) fail(`ReferenceEditor_CORPUS_PATH points to non-existent path: ${corpus}`);
	return corpus;
}

function verifyCorpusSha(corpus, policy) {
	const pin = policy.similarity_corpus;
	const expected = pin?.commit_sha?.trim();
	if (!expected) {
		if (mustEnforceSimilarityGate()) {
			fail(
				'similarity_corpus.commit_sha is missing in docs/legal/ALLOWED-DEPENDENCIES.yaml. ' +
					'Gate 2 cannot run without a pinned corpus SHA.',
			);
		}
		console.warn('WARN: similarity_corpus.commit_sha not configured; skipping SHA verification.');
		return;
	}
	const res = spawnSync('git', ['-C', corpus, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
	if (res.status !== 0) {
		fail(`ReferenceEditor corpus at ${corpus} is not a git checkout (git rev-parse failed).`);
	}
	const actual = res.stdout.trim();
	if (actual !== expected) {
		fail(
			`ReferenceEditor corpus SHA mismatch: expected ${expected} (${pin.pin_label ?? 'pinned'}), got ${actual}. ` +
				'Re-clone or amend similarity_corpus.commit_sha in ALLOWED-DEPENDENCIES.yaml.',
		);
	}
	ok(`Corpus SHA verified (${pin.pin_label ?? 'pinned'}): ${actual}`);
}

function mustEnforceSimilarityGate() {
	return (
		process.env.CI === 'true' ||
		process.env.GITHUB_ACTIONS === 'true' ||
		process.env.GITHUB_REF_PROTECTED === 'true' ||
		process.env.EDITOR_CLONE_REQUIRE_SIMILARITY === '1' ||
		process.env.EDITOR_CLONE_RELEASE === '1'
	);
}

function runJscpd({ tier, includeGlobs, excludeGlobs, corpus, reportDir }) {
	ensureDir(reportDir);

	const pattern = [...includeGlobs, `${corpus}/**/*.ts`, `${corpus}/**/*.js`].join(',');
	const ignore = excludeGlobs.length ? excludeGlobs.join(',') : null;

	const args = [
		'jscpd',
		'--pattern',
		pattern,
		'--reporters',
		'json',
		'--min-tokens',
		String(MIN_TOKENS),
		'--threshold',
		'100', // we filter ourselves in parseReport so jscpd never short-circuits
		'--output',
		reportDir,
		'--gitignore',
		'--silent',
	];
	if (ignore) args.push('--ignore', ignore);

	const res = spawnSync('pnpm', ['exec', ...args], { cwd: ROOT, encoding: 'utf8' });
	if (res.status !== 0 && res.status !== null) {
		console.error(res.stderr || res.stdout);
		fail(`jscpd exited with status ${res.status} during ${tier} pass`);
	}
	const reportPath = resolve(reportDir, 'jscpd-report.json');
	if (!existsSync(reportPath)) {
		// jscpd writes nothing when no duplicates were found at threshold 100.
		// Synthesize an empty report so downstream parsing is uniform.
		writeFileSync(reportPath, JSON.stringify({ duplicates: [], statistics: {} }, null, 2));
	}
	return reportPath;
}

function parseAndEnforce({ tier, threshold, reportPath, ourPathPrefix, corpus }) {
	const report = JSON.parse(readFileSync(reportPath, 'utf8'));
	const violations = [];
	for (const dup of report.duplicates || []) {
		const first = dup.firstFile?.name ?? '';
		const second = dup.secondFile?.name ?? '';
		// Only flag pairs where one side is ours and the other is the corpus.
		const ourFile = first.startsWith(ourPathPrefix) ? first : second.startsWith(ourPathPrefix) ? second : null;
		if (!ourFile) continue;
		const theirFile = ourFile === first ? second : first;
		if (!theirFile.startsWith(corpus)) continue;
		const ourTotal = (ourFile === first ? dup.firstFile : dup.secondFile)?.totalTokens || 1;
		const similarity = (dup.tokens / ourTotal) * 100;
		if (similarity >= threshold) {
			violations.push({ ourFile, theirFile, tokens: dup.tokens, similarity });
		}
	}

	if (violations.length) {
		console.error(`\nSIMILARITY VIOLATIONS (Tier ${tier}, threshold ${threshold}%):`);
		for (const v of violations) {
			console.error(`  - ${v.ourFile}`);
			console.error(`    matches ${v.theirFile}`);
			console.error(`    tokens=${v.tokens}, similarity=${v.similarity.toFixed(2)}%`);
		}
		fail(`Tier ${tier}: ${violations.length} block(s) at or above ${threshold}% similarity threshold`);
	}
	ok(`Tier ${tier}: no source block at or above ${threshold}% similarity (corpus: ${corpus})`);
}

function expandTierBToIncludeGlobs(patterns) {
	return patterns.map(p => (isAbsolute(p) ? p : resolve(ROOT, p)));
}

function runTierA({ policy, corpus }) {
	const threshold = policy.similarity_tier_a_threshold_percent ?? 15;
	const tierBPatterns = policy.similarity_tier_b_patterns ?? [];
	const excluded = policy.similarity_excluded_patterns ?? [];

	// Tier A includes "packages/**/src/**/*.ts" minus Tier B (excluded so the Tier B pass owns them).
	const includeGlobs = [resolve(ROOT, 'packages/**/src/**/*.ts')];
	const excludeGlobs = [...excluded, ...tierBPatterns];

	const reportPath = runJscpd({
		tier: 'A',
		includeGlobs,
		excludeGlobs,
		corpus,
		reportDir: resolve(REPORTS_DIR, 'tier-a'),
	});
	parseAndEnforce({
		tier: 'A',
		threshold,
		reportPath,
		ourPathPrefix: resolve(ROOT, 'packages'),
		corpus,
	});
}

function runTierB({ policy, corpus }) {
	const threshold = policy.similarity_tier_b_threshold_percent ?? 8;
	const tierBPatterns = policy.similarity_tier_b_patterns ?? [];
	if (!tierBPatterns.length) {
		ok('Tier B: no Tier B patterns configured yet (none of those files exist at this slice; skip)');
		return;
	}
	const includeGlobs = expandTierBToIncludeGlobs(tierBPatterns);
	const reportPath = runJscpd({
		tier: 'B',
		includeGlobs,
		excludeGlobs: [],
		corpus,
		reportDir: resolve(REPORTS_DIR, 'tier-b'),
	});
	parseAndEnforce({
		tier: 'B',
		threshold,
		reportPath,
		ourPathPrefix: resolve(ROOT, 'packages'),
		corpus,
	});
}

function main() {
	const policy = loadPolicy();
	const corpus = checkCorpus();
	if (!corpus) return;
	verifyCorpusSha(corpus, policy);
	runTierA({ policy, corpus });
	runTierB({ policy, corpus });
	console.log('\nSimilarity gate: PASS\n');
}

main();
