// SPDX-License-Identifier: MIT

import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
	FEATURE_MANIFEST_CATEGORIES,
	FEATURE_MANIFEST_REGISTRY,
	assertFeatureManifestRegistry,
	getFeatureManifestById,
	getFeatureManifestCategorySummary,
	getFeatureManifestIds,
	getFeatureManifestsByCategory,
	type FeatureManifestEntry,
} from '../src/index.js';

const packagesRoot = resolve(import.meta.dirname, '../..');

function workspacePackageDirs(): string[] {
	return readdirSync(packagesRoot)
		.filter(dir => existsSync(join(packagesRoot, dir, 'package.json')))
		.sort();
}

describe('P23 feature manifest registry', () => {
	it('covers every workspace package with a stable id and manifest file', () => {
		const packageDirs = workspacePackageDirs();
		expect(getFeatureManifestIds()).toEqual(packageDirs);
		for (const dir of packageDirs) expect(existsSync(join(packagesRoot, dir, 'builder-manifest.ts'))).toBe(true);
	});

	it('validates uniqueness, dependency pointers, license pointers, and categories', () => {
		expect(() => assertFeatureManifestRegistry(FEATURE_MANIFEST_REGISTRY)).not.toThrow();
		const categories = new Set(FEATURE_MANIFEST_CATEGORIES);
		for (const entry of FEATURE_MANIFEST_REGISTRY) {
			expect(categories.has(entry.category)).toBe(true);
			expect(entry.packageName).toBe(
				JSON.parse(readFileSync(join(packagesRoot, entry.id, 'package.json'), 'utf8')).name,
			);
			expect(entry.license.policyPath).toBe('LICENSE-POLICY.md');
			expect(entry.license.packageJsonPath).toBe(`packages/${entry.id}/package.json`);
		}
	});

	it('exposes category lookup helpers', () => {
		expect(getFeatureManifestById('paragraph')?.displayName).toBe('Paragraph');
		expect(getFeatureManifestsByCategory('AI').some(entry => entry.id === 'ai-chat')).toBe(true);
		expect(getFeatureManifestCategorySummary().Core).toBeGreaterThan(0);
	});

	it('keeps per-package manifests in sync with the generated registry', async () => {
		for (const entry of FEATURE_MANIFEST_REGISTRY) {
			const manifestUrl = pathToFileURL(join(packagesRoot, entry.id, 'builder-manifest.ts')).href;
			const imported = (await import(manifestUrl)) as { readonly builderManifest: FeatureManifestEntry };
			expect(imported.builderManifest).toEqual(entry);
		}
	});
});
