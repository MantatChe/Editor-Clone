// SPDX-License-Identifier: MIT

import { FEATURE_MANIFEST_CATEGORIES, type FeatureManifestEntry, type FeatureManifestRegistry } from './types.js';

const CATEGORY_SET = new Set<string>(FEATURE_MANIFEST_CATEGORIES);

export function validateFeatureManifestRegistry(registry: FeatureManifestRegistry): readonly string[] {
	const errors: string[] = [];
	const ids = new Set<string>();
	const packageNames = new Set<string>();
	const duplicateIds = new Set<string>();
	const duplicatePackageNames = new Set<string>();

	for (const entry of registry) {
		if (ids.has(entry.id)) duplicateIds.add(entry.id);
		ids.add(entry.id);
		if (packageNames.has(entry.packageName)) duplicatePackageNames.add(entry.packageName);
		packageNames.add(entry.packageName);
	}

	for (const id of duplicateIds) errors.push(`duplicate feature id: ${id}`);
	for (const packageName of duplicatePackageNames) errors.push(`duplicate package name: ${packageName}`);

	for (const entry of registry) validateEntry(entry, ids, errors);
	return errors;
}

export function assertFeatureManifestRegistry(registry: FeatureManifestRegistry): void {
	const errors = validateFeatureManifestRegistry(registry);
	if (errors.length > 0) throw new Error(`Invalid feature manifest registry:\n${errors.join('\n')}`);
}

function validateEntry(entry: FeatureManifestEntry, ids: ReadonlySet<string>, errors: string[]): void {
	if (!entry.id) errors.push('feature id is empty');
	if (!entry.displayName) errors.push(`${entry.id}: displayName is empty`);
	if (!CATEGORY_SET.has(entry.category)) errors.push(`${entry.id}: unsupported category ${entry.category}`);
	if (!entry.description) errors.push(`${entry.id}: description is empty`);
	if (!entry.packageName.startsWith('@editor-clone/')) errors.push(`${entry.id}: packageName must be @editor-clone/*`);
	if (entry.packageImport.packageName !== entry.packageName) {
		errors.push(`${entry.id}: packageImport.packageName does not match packageName`);
	}
	if (entry.packageImport.importPath !== entry.packageName) {
		errors.push(`${entry.id}: packageImport.importPath does not match packageName`);
	}
	if (entry.license.packageName !== entry.packageName) errors.push(`${entry.id}: license package pointer mismatch`);
	if (!entry.license.license) errors.push(`${entry.id}: license is empty`);
	if (!entry.license.packageJsonPath.endsWith('/package.json')) {
		errors.push(`${entry.id}: license packageJsonPath must point to package.json`);
	}
	if (entry.bundleSize.estimatedBytes < 0) errors.push(`${entry.id}: bundle estimate must be non-negative`);
	if (entry.flags.browserTestTags.length === 0) errors.push(`${entry.id}: browserTestTags must not be empty`);

	for (const dependency of entry.dependencies) {
		if (dependency === entry.id) errors.push(`${entry.id}: self dependency is not allowed`);
		if (!ids.has(dependency)) errors.push(`${entry.id}: unknown dependency ${dependency}`);
	}
	for (const conflict of entry.conflicts) {
		if (conflict.featureId === entry.id) errors.push(`${entry.id}: self conflict is not allowed`);
		if (!ids.has(conflict.featureId)) errors.push(`${entry.id}: unknown conflict ${conflict.featureId}`);
		if (!conflict.reason) errors.push(`${entry.id}: conflict ${conflict.featureId} has no reason`);
		if (!conflict.resolution) errors.push(`${entry.id}: conflict ${conflict.featureId} has no resolution`);
	}
}
