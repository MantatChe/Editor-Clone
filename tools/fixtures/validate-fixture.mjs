// SPDX-License-Identifier: MIT
/**
 * Validates fixture directory layout for paste corpora.
 * Usage: node tools/fixtures/validate-fixture.mjs tests/fixtures/word/lists/mso-list-decimal
 */

import { access } from 'node:fs/promises';
import { resolve } from 'node:path';

const REQUIRED = ['input.html', 'expected-model.json', 'expected-output.html', 'metadata.json'];

const dir = resolve(process.argv[2] ?? '');
if (!dir) {
	console.error('Usage: node tools/fixtures/validate-fixture.mjs <fixture-dir>');
	process.exit(1);
}

let failed = false;
for (const name of REQUIRED) {
	try {
		await access(resolve(dir, name));
	} catch {
		console.error(`MISSING: ${name}`);
		failed = true;
	}
}

if (failed) process.exit(1);
console.log(`OK: ${dir}`);
