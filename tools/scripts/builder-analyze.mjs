#!/usr/bin/env node
// SPDX-License-Identifier: MIT

import { existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');

async function main() {
	const args = parseArgs(process.argv.slice(2));
	if (args.help) {
		printHelp();
		return;
	}
	const { createBuilderAnalysisJson, createBuilderAnalysisReport } = await importBuiltPackage(
		'@editor-clone/builder-analysis',
		'packages/builder-analysis/dist/index.js',
	);
	const { resolveEditorBuild } = await importBuiltPackage(
		'@editor-clone/builder-resolver',
		'packages/builder-resolver/dist/index.js',
	);
	const resolution = resolveEditorBuild({ selectedFeatureIds: args.features, excludedFeatureIds: args.excludes });
	const report = createBuilderAnalysisReport({
		resolution,
		selectedFeatureIds: args.features,
		targetBrowsers: args.targetBrowsers,
		generatedBy: 'tools/scripts/builder-analyze.mjs',
	});
	const json = createBuilderAnalysisJson(report);
	if (args.outFile) writeFileSync(args.outFile, json);
	else process.stdout.write(json);
	if (args.failOnBlocked && !report.ok) process.exitCode = 2;
}

async function importBuiltPackage(packageName, relativePath) {
	const file = resolve(ROOT, relativePath);
	if (!existsSync(file)) {
		throw new Error(
			`${packageName} build output is missing at ${relativePath}. Run pnpm --filter ${packageName} build before builder analysis CLI.`,
		);
	}
	return import(pathToFileURL(file).href);
}

function parseArgs(argv) {
	const args = {
		features: [],
		excludes: [],
		targetBrowsers: [],
		outFile: undefined,
		failOnBlocked: false,
		help: false,
	};
	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];
		if (arg === '--help' || arg === '-h') args.help = true;
		else if (arg === '--fail-on-blocked') args.failOnBlocked = true;
		else if (arg === '--features') args.features.push(...splitList(readValue(argv, ++index, arg)));
		else if (arg.startsWith('--features=')) args.features.push(...splitList(arg.slice('--features='.length)));
		else if (arg === '--exclude') args.excludes.push(...splitList(readValue(argv, ++index, arg)));
		else if (arg.startsWith('--exclude=')) args.excludes.push(...splitList(arg.slice('--exclude='.length)));
		else if (arg === '--target-browser') args.targetBrowsers.push(readValue(argv, ++index, arg));
		else if (arg.startsWith('--target-browser=')) args.targetBrowsers.push(arg.slice('--target-browser='.length));
		else if (arg === '--out') args.outFile = readValue(argv, ++index, arg);
		else if (arg.startsWith('--out=')) args.outFile = arg.slice('--out='.length);
		else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
		else args.features.push(...splitList(arg));
	}
	if (args.features.length === 0 && !args.help) args.features.push('paragraph');
	return {
		...args,
		features: unique(args.features),
		excludes: unique(args.excludes),
		targetBrowsers: unique(args.targetBrowsers),
	};
}

function splitList(value) {
	return value
		.split(',')
		.map(item => item.trim())
		.filter(Boolean);
}

function readValue(argv, index, option) {
	const value = argv[index];
	if (!value) throw new Error(`${option} expects a value.`);
	return value;
}

function unique(values) {
	return [...new Set(values)];
}

function printHelp() {
	process.stdout.write(
		`Usage: node tools/scripts/builder-analyze.mjs --features paragraph,heading [options]\n\nOptions:\n  --features <ids>          Comma-separated feature ids. Positional ids also work.\n  --exclude <ids>           Comma-separated feature ids to reject during resolution.\n  --target-browser <name>   Browser target to include in unsupported-browser warnings. Repeatable.\n  --out <file>              Write JSON report to a file instead of stdout.\n  --fail-on-blocked         Exit with code 2 when the resolver rejects the selection.\n`,
	);
}

await main();
