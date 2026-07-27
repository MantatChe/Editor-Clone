// SPDX-License-Identifier: MIT
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type PackageJson = {
	name?: string;
	scripts?: Record<string, string>;
};

type WorkspacePackage = {
	readonly relativePath: string;
	readonly name: string;
	readonly hasBuildInputs: boolean;
	readonly hasTypeScriptInputs: boolean;
	readonly testFiles: readonly string[];
	readonly buildScript: string | undefined;
	readonly typecheckScript: string | undefined;
	readonly testScript: string | undefined;
};

const rootPath = resolve(process.cwd(), '../..');
const workspaceRoots = ['apps', 'packages', 'servers'] as const;

function workspacePackages(): WorkspacePackage[] {
	return workspaceRoots.flatMap(workspaceRoot => {
		const absoluteWorkspaceRoot = join(rootPath, workspaceRoot);
		if (!existsSync(absoluteWorkspaceRoot)) return [];

		return readdirSync(absoluteWorkspaceRoot)
			.map(childName => join(workspaceRoot, childName))
			.filter(relativePath => existsSync(join(rootPath, relativePath, 'package.json')))
			.map(relativePath => {
				const packageJson = JSON.parse(
					readFileSync(join(rootPath, relativePath, 'package.json'), 'utf8'),
				) as PackageJson;
				return {
					relativePath,
					name: packageJson.name ?? relativePath,
					hasBuildInputs: hasBuildInputs(join(rootPath, relativePath)),
					hasTypeScriptInputs: hasTypeScriptInputs(join(rootPath, relativePath)),
					testFiles: findTestFiles(join(rootPath, relativePath)),
					buildScript: packageJson.scripts?.build,
					typecheckScript: packageJson.scripts?.typecheck,
					testScript: packageJson.scripts?.test,
				};
			});
	});
}

function hasBuildInputs(packageRoot: string): boolean {
	return existsSync(join(packageRoot, 'src')) || existsSync(join(packageRoot, 'tsup.config.ts'));
}

function hasTypeScriptInputs(packageRoot: string): boolean {
	return (
		existsSync(join(packageRoot, 'tsconfig.json')) ||
		findFiles(packageRoot, filePath => /\.(?:ts|tsx)$/.test(filePath)).length > 0
	);
}

function findTestFiles(packageRoot: string): string[] {
	return findFiles(packageRoot, filePath => /\.(?:test|spec)\.tsx?$/.test(filePath));
}

function findFiles(packageRoot: string, predicate: (filePath: string) => boolean): string[] {
	const files: string[] = [];
	walk(packageRoot, filePath => {
		if (predicate(filePath)) files.push(filePath.slice(packageRoot.length + 1));
	});
	return files.sort();
}

function walk(directory: string, visit: (filePath: string) => void): void {
	for (const entry of readdirSync(directory)) {
		const child = join(directory, entry);
		if (entry === 'node_modules' || entry === 'dist' || entry === '.turbo') continue;
		const stat = statSync(child);
		if (stat.isDirectory()) {
			walk(child, visit);
			continue;
		}
		if (stat.isFile()) visit(child);
	}
}

describe('workspace test script coverage', () => {
	it('gives every workspace package with test files a package-level test script', () => {
		const packagesWithUnreachableTests = workspacePackages()
			.filter(pkg => pkg.testFiles.length > 0 && !pkg.testScript)
			.map(pkg => `${pkg.relativePath} (${pkg.name}) has ${pkg.testFiles.length} test files but no scripts.test`);

		expect(packagesWithUnreachableTests).toEqual([]);
	});

	it('does not leave stale package-level test scripts without local test files', () => {
		const packagesWithStaleTestScripts = workspacePackages()
			.filter(pkg => pkg.testFiles.length === 0 && pkg.testScript)
			.map(pkg => `${pkg.relativePath} (${pkg.name}) has scripts.test but no *.test.ts/*.spec.ts files`);

		expect(packagesWithStaleTestScripts).toEqual([]);
	});

	it('gives every TypeScript workspace package a package-level typecheck script', () => {
		const packagesWithUnreachableTypeScript = workspacePackages()
			.filter(pkg => pkg.hasTypeScriptInputs && !pkg.typecheckScript)
			.map(pkg => `${pkg.relativePath} (${pkg.name}) has TypeScript inputs but no scripts.typecheck`);

		expect(packagesWithUnreachableTypeScript).toEqual([]);
	});

	it('does not leave stale package-level typecheck scripts without TypeScript inputs', () => {
		const packagesWithStaleTypecheckScripts = workspacePackages()
			.filter(pkg => !pkg.hasTypeScriptInputs && pkg.typecheckScript)
			.map(pkg => `${pkg.relativePath} (${pkg.name}) has scripts.typecheck but no TypeScript inputs`);

		expect(packagesWithStaleTypecheckScripts).toEqual([]);
	});

	it('gives every source-built workspace package a package-level build script', () => {
		const packagesWithUnreachableBuildInputs = workspacePackages()
			.filter(pkg => pkg.hasBuildInputs && !pkg.buildScript)
			.map(pkg => `${pkg.relativePath} (${pkg.name}) has build inputs but no scripts.build`);

		expect(packagesWithUnreachableBuildInputs).toEqual([]);
	});

	it('does not leave stale package-level build scripts without build inputs', () => {
		const packagesWithStaleBuildScripts = workspacePackages()
			.filter(pkg => !pkg.hasBuildInputs && pkg.buildScript)
			.map(pkg => `${pkg.relativePath} (${pkg.name}) has scripts.build but no src/ or tsup.config.ts`);

		expect(packagesWithStaleBuildScripts).toEqual([]);
	});

	it('does not leave implemented package READMEs claiming empty P0 stubs', () => {
		const staleReadmes = workspacePackages()
			.filter(pkg => existsSync(join(rootPath, pkg.relativePath, 'README.md')))
			.filter(pkg => {
				const readmeText = readFileSync(join(rootPath, pkg.relativePath, 'README.md'), 'utf8');
				return /Current status \(P0-S01\).*empty stub/i.test(readmeText);
			})
			.map(pkg => `${pkg.relativePath} (${pkg.name}) README still says empty P0 stub`);

		expect(staleReadmes).toEqual([]);
	});
});
