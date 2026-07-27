// SPDX-License-Identifier: MIT

import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';

export type MetadataValidationSeverity = 'error' | 'warning';

export interface MetadataValidationIssue {
	readonly severity: MetadataValidationSeverity;
	readonly code: string;
	readonly message: string;
	readonly path: string;
}

export interface MetadataPluginEntry {
	readonly className?: unknown;
	readonly path?: unknown;
	readonly uiComponents?: unknown;
}

export interface PackageMetadata {
	readonly plugins?: unknown;
}

export interface ValidateMetadataOptions {
	readonly packageRoot?: string;
}

export interface MetadataValidationResult {
	readonly ok: boolean;
	readonly issues: readonly MetadataValidationIssue[];
}

/**
 * Validate a package metadata JSON file against the package source it claims
 * to describe.
 */
export async function validateMetadataFile(
	metadataPath: string,
	options: ValidateMetadataOptions = {},
): Promise<MetadataValidationResult> {
	const absoluteMetadataPath = resolve(metadataPath);
	const packageRoot = resolve(options.packageRoot ?? dirname(absoluteMetadataPath));
	let parsed: PackageMetadata;

	try {
		parsed = JSON.parse(await readFile(absoluteMetadataPath, 'utf8')) as PackageMetadata;
	} catch (error) {
		return result([
			{
				severity: 'error',
				code: 'metadata-json-invalid',
				message: `Cannot parse metadata JSON: ${error instanceof Error ? error.message : String(error)}`,
				path: absoluteMetadataPath,
			},
		]);
	}

	return validateMetadata(parsed, { packageRoot });
}

export async function validateMetadata(
	metadata: PackageMetadata,
	options: Required<ValidateMetadataOptions>,
): Promise<MetadataValidationResult> {
	const issues: MetadataValidationIssue[] = [];
	const plugins = Array.isArray(metadata.plugins) ? (metadata.plugins as MetadataPluginEntry[]) : [];

	if (!Array.isArray(metadata.plugins)) {
		issues.push({
			severity: 'error',
			code: 'metadata-plugins-missing',
			message: 'Metadata must contain a plugins array.',
			path: 'plugins',
		});
		return result(issues);
	}

	for (const [index, plugin] of plugins.entries()) {
		await validatePluginEntry(plugin, index, options.packageRoot, issues);
	}

	return result(issues);
}

async function validatePluginEntry(
	plugin: MetadataPluginEntry,
	index: number,
	packageRoot: string,
	issues: MetadataValidationIssue[],
): Promise<void> {
	const pathPrefix = `plugins[${index}]`;
	const className = normalizeIdentifier(plugin.className);
	const sourcePath = normalizePath(plugin.path);

	if (!className) {
		issues.push({
			severity: 'error',
			code: 'metadata-plugin-classname-invalid',
			message: 'Plugin entry must define a valid className.',
			path: `${pathPrefix}.className`,
		});
	}
	if (!sourcePath) {
		issues.push({
			severity: 'error',
			code: 'metadata-plugin-path-invalid',
			message: 'Plugin entry must define a source path.',
			path: `${pathPrefix}.path`,
		});
		return;
	}

	const absoluteSourcePath = resolve(packageRoot, sourcePath);
	let source = '';
	try {
		source = await readFile(absoluteSourcePath, 'utf8');
	} catch {
		issues.push({
			severity: 'error',
			code: 'metadata-plugin-path-missing',
			message: `Plugin source file does not exist: ${sourcePath}`,
			path: `${pathPrefix}.path`,
		});
		return;
	}

	if (className && !sourceExportsIdentifier(source, className)) {
		issues.push({
			severity: 'error',
			code: 'metadata-plugin-classname-not-exported',
			message: `className "${className}" is not exported by ${sourcePath}.`,
			path: `${pathPrefix}.className`,
		});
	}

	for (const [componentIndex, componentName] of readUiComponents(plugin.uiComponents).entries()) {
		if (!sourceRegistersUiComponent(source, componentName)) {
			issues.push({
				severity: 'error',
				code: 'metadata-ui-component-not-registered',
				message: `uiComponent "${componentName}" is not registered in ${sourcePath}.`,
				path: `${pathPrefix}.uiComponents[${componentIndex}]`,
			});
		}
	}
}

function normalizeIdentifier(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return /^[A-Za-z_$][\w$]*$/u.test(trimmed) ? trimmed : null;
}

function normalizePath(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.includes('\0') || resolve('/', trimmed) === trimmed) return null;
	return trimmed;
}

function readUiComponents(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function sourceExportsIdentifier(source: string, identifier: string): boolean {
	const escaped = escapeRegExp(identifier);
	return (
		new RegExp(`export\\s+default\\s+class\\s+${escaped}\\b`, 'u').test(source) ||
		new RegExp(`export\\s+class\\s+${escaped}\\b`, 'u').test(source) ||
		new RegExp(`export\\s*\\{[^}]*\\b${escaped}\\b[^}]*\\}`, 'u').test(source)
	);
}

function sourceRegistersUiComponent(source: string, componentName: string): boolean {
	const escaped = escapeRegExp(componentName);
	return new RegExp(`\\.componentFactory\\.add\\(\\s*['"]${escaped}['"]`, 'u').test(source);
}

function result(issues: readonly MetadataValidationIssue[]): MetadataValidationResult {
	return {
		ok: !issues.some(issue => issue.severity === 'error'),
		issues,
	};
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
