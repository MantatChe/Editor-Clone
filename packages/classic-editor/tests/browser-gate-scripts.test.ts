// SPDX-License-Identifier: MIT
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type PackageJson = {
	scripts?: Record<string, string>;
};

const rootPath = resolve(process.cwd(), '../..');
const rootPackageJson = JSON.parse(readFileSync(join(rootPath, 'package.json'), 'utf8')) as PackageJson;
const e2ePackageJson = JSON.parse(readFileSync(join(rootPath, 'apps/e2e/package.json'), 'utf8')) as PackageJson;
const rootScripts = rootPackageJson.scripts ?? {};
const e2eScripts = e2ePackageJson.scripts ?? {};
const browserGateRunner = readFileSync(join(rootPath, 'tools/scripts/test-browser.mjs'), 'utf8');
const readmeText = readFileSync(join(rootPath, 'README.md'), 'utf8');
const promptManualText = readFileSync(join(rootPath, 'docs/prompts/PROMPT-MANUAL.md'), 'utf8');
const testWorkflowText = readFileSync(join(rootPath, '.github/workflows/test.yml'), 'utf8');
const releaseWorkflowText = readFileSync(join(rootPath, '.github/workflows/release.yml'), 'utf8');
const pullRequestTemplateText = readFileSync(join(rootPath, '.github/pull_request_template.md'), 'utf8');
const playwrightConfigText = readFileSync(join(rootPath, 'apps/e2e/playwright.config.ts'), 'utf8');
const classicEditorE2eHelperText = readFileSync(join(rootPath, 'apps/e2e/tests/helpers/classic-editor.ts'), 'utf8');
const workflowTexts = new Map(
	readdirSync(join(rootPath, '.github/workflows'))
		.filter(fileName => fileName.endsWith('.yml') || fileName.endsWith('.yaml'))
		.sort()
		.map(fileName => [fileName, readFileSync(join(rootPath, '.github/workflows', fileName), 'utf8')]),
);

const e2eSpecFileNames = readdirSync(join(rootPath, 'apps/e2e/tests')).filter(fileName =>
	fileName.endsWith('.spec.ts'),
);
const e2eSpecPaths = new Set(e2eSpecFileNames.map(fileName => `apps/e2e/tests/${fileName}`));

const phaseSmokeSpecs = e2eSpecFileNames
	.map(fileName => /^p(\d+)-smoke\.spec\.ts$/.exec(fileName))
	.filter((match): match is RegExpExecArray => Boolean(match))
	.map(match => Number(match[1]))
	.sort((a, b) => a - b)
	.map(phase => ({
		phase,
		scriptName: `test:p${phase}-smoke`,
		specPath: `apps/e2e/tests/p${phase}-smoke.spec.ts`,
	}));

const phaseFeatureSpecs = e2eSpecFileNames
	.map(fileName => /^p(\d+)-features\.spec\.ts$/.exec(fileName))
	.filter((match): match is RegExpExecArray => Boolean(match))
	.map(match => Number(match[1]))
	.filter(phase => phase >= 7)
	.sort((a, b) => a - b)
	.map(phase => ({
		phase,
		scriptName: `test:p${phase}-features`,
		specPath: `apps/e2e/tests/p${phase}-features.spec.ts`,
		roundsEnv: `P${phase}_FEATURE_ROUNDS=20`,
	}));

const standalonePhaseBrowserSpecs = [
	{ phase: 23, scriptName: 'test:p23-builder', specPath: 'apps/e2e/tests/p23-builder.spec.ts' },
] as const;

const nonPhaseBrowserSpecScripts = new Map([
	['accessibility-audit.spec.ts', ['test:accessibility-audit']],
	['contenteditable-behavior.spec.ts', ['test:contenteditable-behavior']],
	['cross-feature-mixed.spec.ts', ['test:cross-feature-mixed']],
	['data-roundtrip-regression.spec.ts', ['test:data-roundtrip-regression']],
	['effect-verification.spec.ts', ['test:effect-verification']],
	['effect-verification-extended.spec.ts', ['test:effect-verification']],
	['format-combinations.spec.ts', ['test:format-combinations']],
	['fuzz-testing.spec.ts', ['test:fuzz-testing']],
	['image-paste-resize-property.spec.ts', ['test:image-paste-resize-property']],
	['ime-cjk-input.spec.ts', ['test:ime-cjk-input']],
	['issue-corpus-replay-p0.spec.ts', ['test:issue-corpus-replay-p0']],
	['mega-fuzz.spec.ts', ['test:mega-fuzz']],
	['mega-fuzz-million.spec.ts', ['test:mega-fuzz-million']],
	['mobile-touch-safari.spec.ts', ['test:mobile-safari']],
	['oracle-fuzz.spec.ts', ['test:oracle-fuzz']],
	['p-all-features.spec.ts', ['test:all-features', 'test:pointer-qa', 'test:stress']],
	['p-composition.spec.ts', ['test:composition']],
	['p-editing-semantics.spec.ts', ['test:editing-semantics']],
	['p-monkey.spec.ts', ['test:browser-monkey']],
	['p-smoke-pointer.spec.ts', ['test:smoke-pointer', 'test:pointer-qa', 'test:stress']],
	['p-stack-all-features.spec.ts', ['test:stack-all-features']],
	['p-visual.spec.ts', ['test:regression:browser']],
	['p-visual-regression.spec.ts', ['test:visual-regression']],
	['p20-accessibility.spec.ts', ['test:p20-accessibility']],
	['p21-headless.spec.ts', ['test:p21-headless-browser']],
	['p23-builder.spec.ts', ['test:p23-builder']],
	['pagination-property.spec.ts', ['test:pagination-property']],
	['paste-property.spec.ts', ['test:paste-property']],
	['paste-wysiwyg-completeness.spec.ts', ['test:paste-wysiwyg-completeness']],
	['performance-benchmarks.spec.ts', ['test:performance-benchmarks']],
	['performance-deep.spec.ts', ['test:performance-deep']],
	['reverse-row28929-invisible-shift-left.spec.ts', ['test:reverse-row28929-invisible-shift-left']],
	['reverse-row29673-unsafe-object-conversion.spec.ts', ['test:reverse-row29673-unsafe-object-conversion']],
	[
		'reverse-row29674-paste-upload-failure-notification.spec.ts',
		['test:reverse-row29674-paste-upload-failure-notification'],
	],
	['reverse-row29676-multiline-placeholder.spec.ts', ['test:reverse-row29676-multiline-placeholder']],
	['reverse-row29677-style-context-autohide.spec.ts', ['test:reverse-row29677-style-context-autohide']],
	['reverse-row29678-paste-as-text.spec.ts', ['test:reverse-row29678-paste-as-text']],
	['reverse-row29680-animated-custom-emoticon.spec.ts', ['test:reverse-row29680-animated-custom-emoticon']],
	['reverse-row29687-interactive-form-input.spec.ts', ['test:reverse-row29687-interactive-form-input']],
	['reverse-row29743-clipboard-toolbar-access.spec.ts', ['test:reverse-row29743-clipboard-toolbar-access']],
	['reverse-row29730-container-aware-indent.spec.ts', ['test:reverse-row29730-container-aware-indent']],
	['reverse-row29729-localized-date-time.spec.ts', ['test:reverse-row29729-localized-date-time']],
	['reverse-row29726-sticky-toolbar-boundary.spec.ts', ['test:reverse-row29726-sticky-toolbar-boundary']],
	['reverse-row29746-multilang-block-wrapper.spec.ts', ['test:reverse-row29746-multilang-block-wrapper']],
	['reverse-row29747-paste-scroll.spec.ts', ['test:reverse-row29747-paste-scroll']],
	['selection-regression.spec.ts', ['test:selection-regression']],
	['toolbar-dialog-clicks.spec.ts', ['test:toolbar-matrix', 'test:pointer-qa', 'test:stress']],
	['toolbar-dialog-matrix.spec.ts', ['test:toolbar-matrix', 'test:pointer-qa', 'test:stress']],
	['user-flow-fuzz.spec.ts', ['test:user-flow-fuzz']],
	['video-embed-resize-property.spec.ts', ['test:video-embed-resize-property']],
	['virtual-rendering-stress.spec.ts', ['test:virtual-rendering-stress']],
	['virtual-rendering-verify.spec.ts', ['test:virtual-rendering-verify']],
	['virtual-user-coverage.spec.ts', ['test:virtual-user-coverage']],
	['virtual-user-model.spec.ts', ['test:virtual-user-model']],
	['virtual-user-strict-undo.spec.ts', ['test:virtual-user-strict-undo']],
	['virtual-user-trace.spec.ts', ['test:virtual-user-trace']],
	['wysiwyg-visual-oracle.spec.ts', ['test:wysiwyg-visual-oracle']],
	['wysiwyg-workflow.spec.ts', ['test:wysiwyg-workflow']],
]);

const directBrowserScriptNames = Object.keys(rootScripts)
	.filter(scriptName => scriptName.startsWith('test:'))
	.filter(scriptName => scriptName !== 'test:browser')
	.filter(scriptName => rootScripts[scriptName]?.includes('playwright test'))
	.sort();
const isolatedBrowserScriptConfigs = new Map([['test:p23-builder', 'apps/e2e/playwright.builder.config.ts']]);
const sharedBrowserScriptNames = directBrowserScriptNames.filter(
	scriptName => !isolatedBrowserScriptConfigs.has(scriptName),
);

const browserGatedPhases = [
	...new Set([...phaseSmokeSpecs, ...phaseFeatureSpecs, ...standalonePhaseBrowserSpecs].map(spec => spec.phase)),
].sort((a, b) => a - b);
const highestBrowserGatedPhase = browserGatedPhases.at(-1) ?? 0;
const documentedSliceGateScripts = [
	'typecheck',
	'test',
	'test:ime',
	'test:fixtures',
	'test:schema-regression',
	'test:regression',
	'build',
	'ci:licenses',
	'ci:similarity-check',
	'ci:api-extractor',
	'test:p22',
	'test:browser',
] as const;
const documentedAuxiliaryBrowserScripts = ['setup:browser', 'test:smoke', 'test:pointer-qa', 'test:stress'] as const;
const expectedStressRoundEnvNames = [
	'P_ALL_FEATURE_ROUNDS',
	'SMOKE_POINTER_ROUNDS',
	'TOOLBAR_MATRIX_ROUNDS',
	...phaseFeatureSpecs.map(spec => `P${spec.phase}_FEATURE_ROUNDS`),
];
const staleGateCountPhrases = [
	'5 quality gates',
	'5 gates',
	'6-Gate',
	'6 gates',
	'all 6 gates',
	'full 17-phase roadmap',
] as const;
const testPolicyScanRoots = ['apps', 'packages', 'servers', 'tests', 'tools'] as const;
const testPolicyFileExtensions = ['.ts', '.tsx', '.js', '.mjs'] as const;
const testPolicyIgnoredDirectories = new Set(['node_modules', 'dist', '.turbo', 'coverage', 'test-results']);
const forbiddenFocusedOrSkippedTestPattern =
	/\b(?:(?:test\s*\.\s*describe)|describe|it|test)\s*\.\s*(?:only|skip|fixme)\s*\(/;

function extractE2eSpecPaths(text: string): string[] {
	return [...text.matchAll(/apps\/e2e\/tests\/[^\s'",\])]+\.spec\.ts/g)].map(match => match[0]).sort();
}

function e2eSpecPatternMatchesExistingSpec(specPattern: string): boolean {
	const normalizedSpecPattern = specPattern.replace(/\$\{[^}]+\}/g, '*');
	if (!normalizedSpecPattern.includes('*')) return e2eSpecPaths.has(normalizedSpecPattern);

	const regex = new RegExp(
		`^${normalizedSpecPattern
			.split('*')
			.map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.join('.*')}$`,
	);
	return [...e2eSpecPaths].some(specPath => regex.test(specPath));
}

function extractRoundEnvNames(command: string): string[] {
	return [...command.matchAll(/(?:^|\s)([A-Z][A-Z0-9_]*_ROUNDS)=\d+/g)].map(match => match[1]);
}

function workflowRunsCommand(workflowText: string, command: string): boolean {
	return new RegExp(`(?:^|\\n)\\s*-?\\s*run:\\s*${command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(?:\\n|$)`).test(
		workflowText,
	);
}

function workflowJobSection(jobName: string): string {
	const start = testWorkflowText.indexOf(`\n  ${jobName}:\n`);
	if (start === -1) return '';
	const rest = testWorkflowText.slice(start + 1);
	const nextJob = rest.slice(1).search(/\n  [a-z0-9-]+:\n/);
	return nextJob === -1 ? rest : rest.slice(0, nextJob + 1);
}

function promptManualVerificationBlock(): string {
	const marker = '### Verification Commands (full gate set, aligned with §4 and §7.1)';
	const start = promptManualText.indexOf(marker);
	if (start === -1) return '';
	const blockStart = promptManualText.indexOf('```bash', start);
	const blockEnd = promptManualText.indexOf('```', blockStart + '```bash'.length);
	if (blockStart === -1 || blockEnd === -1) return '';
	return promptManualText.slice(blockStart, blockEnd);
}

function phaseFeatureRoundSourceText(phase: number): string {
	const specPath = join(rootPath, 'apps/e2e/tests', `p${phase}-features.spec.ts`);
	const helperPath = join(rootPath, 'apps/e2e/tests/helpers', `feature-catalog-p${phase}.ts`);
	const specText = readFileSync(specPath, 'utf8');

	try {
		return `${specText}\n${readFileSync(helperPath, 'utf8')}`;
	} catch {
		return specText;
	}
}

function collectPolicySourceFiles(relativeDirectory: string): string[] {
	const absoluteDirectory = join(rootPath, relativeDirectory);
	const files: string[] = [];

	for (const entry of readdirSync(absoluteDirectory)) {
		if (testPolicyIgnoredDirectories.has(entry)) continue;

		const relativePath = join(relativeDirectory, entry);
		const stat = statSync(join(rootPath, relativePath));

		if (stat.isDirectory()) {
			files.push(...collectPolicySourceFiles(relativePath));
			continue;
		}

		if (stat.isFile() && testPolicyFileExtensions.some(extension => relativePath.endsWith(extension))) {
			files.push(relativePath);
		}
	}

	return files;
}

function extractWorkflowPnpmScriptReferences(workflowText: string): string[] {
	return [...workflowText.matchAll(/^\s*-?\s*run:\s*pnpm\s+([^\s|&]+)/gm)]
		.map(match => match[1])
		.filter(scriptName => !['install', 'exec'].includes(scriptName))
		.filter(scriptName => !scriptName.startsWith('-'))
		.map(scriptName => scriptName.replace(/^run$/, ''))
		.filter(Boolean);
}

function playwrightWaitForFunctionTimeoutArgOffenders(): string[] {
	return collectPolicySourceFiles('apps/e2e/tests').flatMap(relativePath => {
		const lines = readFileSync(join(rootPath, relativePath), 'utf8').split('\n');
		const offenders: string[] = [];

		for (let index = 0; index < lines.length; index++) {
			if (!lines[index]?.includes('waitForFunction(')) continue;

			const lookahead = lines.slice(index + 1, index + 40);
			const timeoutLineOffset = lookahead.findIndex(line => /\{\s*timeout(?::|\s*[},])/.test(line));
			if (timeoutLineOffset === -1) continue;

			const linesBeforeTimeout = lookahead.slice(0, timeoutLineOffset).filter(line => line.trim() !== '');
			const previousNonEmptyLine = linesBeforeTimeout.at(-1)?.trim() ?? '';
			if (previousNonEmptyLine !== 'undefined,') offenders.push(`${relativePath}:${index + 1}`);
		}

		return offenders;
	});
}

describe('browser gate package scripts', () => {
	it('exposes every phase smoke spec as a direct script and aggregate smoke gate member', () => {
		expect(phaseSmokeSpecs.length).toBeGreaterThan(0);
		expect(rootScripts['test:smoke'], 'test:smoke aggregate').toContain('apps/e2e/tests/p*-smoke.spec.ts');

		for (const spec of phaseSmokeSpecs) {
			expect(rootScripts[spec.scriptName], spec.scriptName).toContain(spec.specPath);
		}
	});

	it('exposes every phase feature spec as a direct script', () => {
		expect(phaseFeatureSpecs.length).toBeGreaterThan(0);

		for (const spec of phaseFeatureSpecs) {
			expect(rootScripts[spec.scriptName], spec.scriptName).toContain(spec.specPath);
		}
	});

	it('keeps every phase feature spec inside pointer and stress gates', () => {
		const pointerGate = rootScripts['test:pointer-qa'] ?? '';
		const stressGate = rootScripts['test:stress'] ?? '';

		for (const spec of phaseFeatureSpecs) {
			expect(pointerGate, `test:pointer-qa includes P${spec.phase}`).toContain(spec.specPath);
			expect(stressGate, `test:stress includes P${spec.phase}`).toContain(spec.specPath);
			expect(stressGate, `test:stress repeats P${spec.phase}`).toContain(spec.roundsEnv);
		}
	});

	it('keeps stress round controls bijective with repeated browser suites', () => {
		expect(extractRoundEnvNames(rootScripts['test:stress'] ?? '')).toEqual(expectedStressRoundEnvNames);
	});

	it('keeps every repeated phase feature suite clamped to at least one finite round', () => {
		for (const spec of phaseFeatureSpecs) {
			const roundSourceText = phaseFeatureRoundSourceText(spec.phase);
			const specText = readFileSync(join(rootPath, spec.specPath), 'utf8');

			expect(roundSourceText, `P${spec.phase} has a phase-specific rounds override`).toContain(
				`P${spec.phase}_FEATURE_ROUNDS`,
			);
			expect(roundSourceText, `P${spec.phase} falls back to P_ALL_FEATURE_ROUNDS`).toContain(
				'P_ALL_FEATURE_ROUNDS',
			);

			if (!specText.includes('registerParseableFeatureMatrix(')) {
				expect(specText, `P${spec.phase} manual loop clamps invalid/non-positive rounds`).toContain(
					'clampFeatureRounds(',
				);
				expect(specText, `P${spec.phase} manual loop uses shared round suffix formatting`).toContain(
					'featureRoundSuffix(',
				);
			}
		}
	});

	it('exposes every non-phase browser spec through an intentional root script', () => {
		const nonPhaseSpecs = e2eSpecFileNames
			.filter(fileName => !/^p\d+-(?:smoke|features)\.spec\.ts$/.test(fileName))
			.sort();

		expect(nonPhaseSpecs).toEqual([...nonPhaseBrowserSpecScripts.keys()].sort());

		for (const [fileName, scriptNames] of nonPhaseBrowserSpecScripts) {
			const specPath = `apps/e2e/tests/${fileName}`;

			for (const scriptName of scriptNames) {
				expect(rootScripts[scriptName], `${scriptName} includes ${fileName}`).toContain(specPath);
			}
		}
	});

	it('keeps every browser spec reachable from the full browser gate runner', () => {
		for (const spec of nonPhaseBrowserSpecScripts.keys()) {
			expect(browserGateRunner, `test:browser includes ${spec}`).toContain(`apps/e2e/tests/${spec}`);
		}

		expect(browserGateRunner, 'test:browser dynamically discovers P7+ feature specs').toContain(
			'^p(\\d+)-features\\.spec\\.ts$',
		);
		expect(browserGateRunner, 'test:browser dynamically discovers phase smoke specs').toContain(
			'^p(\\d+)-smoke\\.spec\\.ts$',
		);
	});

	it('does not leave stale browser spec paths in root scripts or the full browser runner', () => {
		const sources = new Map([
			...Object.entries(rootScripts).map(
				([scriptName, command]) => [`package.json:${scriptName}`, command] as const,
			),
			['tools/scripts/test-browser.mjs', browserGateRunner] as const,
		]);

		for (const [sourceName, sourceText] of sources) {
			for (const specPath of extractE2eSpecPaths(sourceText)) {
				expect(e2eSpecPatternMatchesExistingSpec(specPath), `${sourceName} references ${specPath}`).toBe(true);
			}
		}
	});

	it('retries failed browser chunks without dropping repeated gate coverage', () => {
		expect(browserGateRunner, 'retry count stays explicit and configurable').toContain(
			'EDITOR_CLONE_BROWSER_CHUNK_RETRIES',
		);
		expect(browserGateRunner, 'retry path calls the same chunk runner').toContain(
			'runBrowserChunkWithRetry(chunk, extraArgs',
		);
		expect(browserGateRunner, 'retry path restarts the shared playground before retrying').toContain(
			'after restarting playground',
		);
		expect(browserGateRunner, 'recovered retry must not claim reduced coverage').toContain('coverage unchanged');
		expect(browserGateRunner, 'retry still uses the original chunk files').toContain('...chunk.files');
		expect(browserGateRunner, 'retry still uses the original chunk grep').toContain(
			"...(chunk.grep ? ['--grep', chunk.grep] : [])",
		);
	});

	it('keeps the full browser runner isolated from stale local playground servers by default', () => {
		expect(browserGateRunner, 'external server mode stays explicit').toContain(
			"EDITOR_CLONE_BROWSER_RUNNER_EXTERNAL_SERVER === '1'",
		);
		expect(browserGateRunner, 'reuse requires an explicit opt-in env var').toContain(
			"EDITOR_CLONE_BROWSER_REUSE_EXISTING_SERVER === '1'",
		);
		expect(browserGateRunner, 'default path moves away from occupied ports instead of reusing them').toContain(
			'already serves content; using an isolated runner port instead',
		);
		expect(
			browserGateRunner,
			'fixed occupied ports fail loudly instead of silently reusing stale content',
		).toContain('Unset EDITOR_CLONE_BROWSER_FIXED_PORT');
	});

	it('keeps direct browser scripts on the shared Playwright config and Chromium project', () => {
		expect(sharedBrowserScriptNames.length).toBeGreaterThan(0);

		for (const scriptName of sharedBrowserScriptNames) {
			const script = rootScripts[scriptName] ?? '';
			expect(script, `${scriptName} uses shared Playwright config`).toContain(
				'--config apps/e2e/playwright.config.ts',
			);
			expect(script, `${scriptName} uses Chromium project`).toContain('--project=chromium');
		}
	});

	it('keeps isolated app browser scripts on their dedicated Playwright configs', () => {
		for (const [scriptName, configPath] of isolatedBrowserScriptConfigs) {
			const script = rootScripts[scriptName] ?? '';
			expect(script, `${scriptName} remains an explicit Playwright gate`).toContain('playwright test');
			expect(script, `${scriptName} uses its isolated app config`).toContain(`--config ${configPath}`);
			expect(script, `${scriptName} stays on Chromium`).toContain('--project=chromium');
			expect(browserGateRunner, `${scriptName} is covered by the full browser runner`).toContain(
				`config: '${configPath}'`,
			);
		}
	});

	it('keeps browser suites out of the unit gate while preserving an explicit e2e package gate', () => {
		expect(rootScripts.test, 'root unit gate excludes browser e2e package').toContain(
			'--filter=!@editor-clone-app/e2e',
		);
		expect(e2eScripts.test, 'e2e package test script').toBe(
			'playwright test --config playwright.config.ts --project=chromium',
		);
		expect(e2eScripts.typecheck, 'e2e package typecheck script').toBe('tsc --noEmit');
	});

	it('keeps README browser-gate phase documentation aligned with checked-in specs', () => {
		expect(highestBrowserGatedPhase).toBeGreaterThanOrEqual(20);
		expect(readmeText, 'intro highest phase').toContain(`through Phase ${highestBrowserGatedPhase}`);
		expect(readmeText, 'browser gate highest phase').toContain(`currently through P${highestBrowserGatedPhase}`);
		expect(readmeText, 'roadmap label is not frozen to the old 17-phase plan').not.toContain(
			'full 17-phase roadmap',
		);

		for (const phase of browserGatedPhases) {
			expect(readmeText, `README roadmap lists P${phase}`).toMatch(new RegExp(`^P${phase}\\s`, 'm'));
		}
	});

	it('keeps README slice-gate command list backed by root package scripts', () => {
		for (const scriptName of documentedSliceGateScripts) {
			expect(rootScripts[scriptName], `root package has ${scriptName}`).toBeTruthy();
			const documentedCommand =
				scriptName === 'ci:api-extractor' ? `pnpm -w run ${scriptName}` : `pnpm ${scriptName}`;
			expect(readmeText, `README documents ${documentedCommand}`).toContain(documentedCommand);
		}
	});

	it('keeps the focused P22 QA automation gate covering every P22 surface', () => {
		const p22Gate = rootScripts['test:p22'] ?? '';

		expect(p22Gate, 'P22 gate is self-contained for dist-dependent probes').toContain('pnpm build');
		expect(p22Gate, 'P22 gate runs headless monkey fuzz').toContain('pnpm test:monkey');
		expect(p22Gate, 'P22 gate runs performance budgets').toContain('pnpm test:performance');
		expect(p22Gate, 'P22 gate runs visual regression policy').toContain('pnpm test:visual-regression');
		expect(p22Gate, 'P22 gate runs browser monkey fuzz').toContain('pnpm test:browser-monkey');
	});

	it('keeps PROMPT-MANUAL full verification block aligned with the documented slice gate scripts', () => {
		const verificationBlock = promptManualVerificationBlock();
		expect(verificationBlock, 'PROMPT-MANUAL verification block exists').not.toBe('');

		for (const scriptName of documentedSliceGateScripts) {
			expect(promptManualText, `PROMPT-MANUAL required scripts table mentions pnpm ${scriptName}`).toContain(
				`pnpm ${scriptName}`,
			);
			expect(verificationBlock, `PROMPT-MANUAL verification block includes pnpm ${scriptName}`).toContain(
				`pnpm ${scriptName}`,
			);
		}
	});

	it('does not leave stale gate-count labels in contributor-facing gate docs', () => {
		const gateDocs = new Map([
			['README.md', readmeText],
			['docs/prompts/PROMPT-MANUAL.md', promptManualText],
			['.github/pull_request_template.md', pullRequestTemplateText],
		]);

		for (const [fileName, text] of gateDocs) {
			for (const phrase of staleGateCountPhrases) {
				expect(text, `${fileName} should not use stale gate label "${phrase}"`).not.toContain(phrase);
			}
		}
	});

	it('does not allow focused, skipped, or fixme tests in committed source', () => {
		const offenders = testPolicyScanRoots
			.flatMap(rootName => collectPolicySourceFiles(rootName))
			.filter(relativePath =>
				forbiddenFocusedOrSkippedTestPattern.test(readFileSync(join(rootPath, relativePath), 'utf8')),
			);

		expect(offenders).toEqual([]);
	});

	it('passes Playwright waitForFunction timeout options as the third argument', () => {
		expect(playwrightWaitForFunctionTimeoutArgOffenders()).toEqual([]);
	});

	it('boots browser tests from editor API readiness instead of document load events', () => {
		expect(classicEditorE2eHelperText, 'navigation should not block on page subresource load events').toContain(
			"waitUntil: 'commit'",
		);
		expect(
			classicEditorE2eHelperText,
			'editor API readiness should not require every page resource to reach complete',
		).toContain("document.readyState !== 'loading'");
		expect(classicEditorE2eHelperText).not.toContain("waitUntil: 'domcontentloaded'");
		expect(classicEditorE2eHelperText).not.toContain("document.readyState === 'complete'");
	});

	it('keeps Playwright-launched Vite playground in e2e no-HMR mode', () => {
		expect(
			playwrightConfigText,
			'direct playwright scripts disable HMR just like tools/scripts/test-browser.mjs',
		).toContain("EDITOR_CLONE_E2E_DISABLE_HMR: '1'");
		expect(playwrightConfigText, 'webServer stdout should be visible when the server exits mid-suite').toContain(
			"stdout: 'pipe'",
		);
		expect(playwrightConfigText, 'webServer stderr should be visible when the server exits mid-suite').toContain(
			"stderr: 'pipe'",
		);
	});

	it('keeps README focused browser commands backed by root package scripts', () => {
		for (const scriptName of documentedAuxiliaryBrowserScripts) {
			expect(rootScripts[scriptName], `root package has ${scriptName}`).toBeTruthy();
			expect(readmeText, `README documents pnpm ${scriptName}`).toContain(`pnpm ${scriptName}`);
		}

		const latestPhaseScript =
			standalonePhaseBrowserSpecs.find(spec => spec.phase === highestBrowserGatedPhase)?.scriptName ??
			(rootScripts[`test:p${highestBrowserGatedPhase}-features`]
				? `test:p${highestBrowserGatedPhase}-features`
				: `test:p${highestBrowserGatedPhase}-smoke`);
		expect(rootScripts[latestPhaseScript], `root package has ${latestPhaseScript}`).toBeTruthy();
		expect(readmeText, `README documents pnpm ${latestPhaseScript}`).toContain(`pnpm ${latestPhaseScript}`);
	});

	it('keeps CI Gate 7 on the canonical browser runner with one-round repeated matrices', () => {
		const browserSmokeJob = workflowJobSection('browser-smoke');
		expect(browserSmokeJob, 'browser-smoke job exists').not.toBe('');
		expect(browserSmokeJob, 'browser-smoke runs the canonical fail-closed browser runner').toContain(
			'- run: pnpm test:browser',
		);

		for (const envName of expectedStressRoundEnvNames) {
			expect(browserSmokeJob, `browser-smoke sets ${envName}=1`).toMatch(new RegExp(`\\b${envName}:\\s*1\\b`));
		}
	});

	it('keeps CI pointer QA one-round envs aligned with every repeated browser suite', () => {
		const pointerQaJob = workflowJobSection('pointer-qa-smoke');
		expect(pointerQaJob, 'pointer-qa-smoke job exists').not.toBe('');
		expect(pointerQaJob, 'pointer QA still runs the focused pointer script').toContain(
			'- run: pnpm test:pointer-qa',
		);

		for (const envName of expectedStressRoundEnvNames) {
			expect(pointerQaJob, `pointer QA sets ${envName}=1`).toMatch(new RegExp(`\\b${envName}:\\s*1\\b`));
		}
	});

	it('keeps the release workflow on the complete documented slice gate set before publishing', () => {
		const requiredReleaseCommands = [
			'pnpm ci:licenses',
			'pnpm ci:similarity-check',
			'pnpm typecheck',
			'pnpm test',
			'pnpm test:ime',
			'pnpm test:fixtures',
			'pnpm test:schema-regression',
			'pnpm test:regression',
			'pnpm build',
			'pnpm ci:api-extractor',
			'pnpm exec playwright install chromium --with-deps',
			'pnpm test:p22',
			'pnpm test:browser',
		];

		for (const command of requiredReleaseCommands) {
			expect(workflowRunsCommand(releaseWorkflowText, command), `release workflow runs ${command}`).toBe(true);
		}

		for (const envName of expectedStressRoundEnvNames) {
			expect(releaseWorkflowText, `release browser gate sets ${envName}=1`).toMatch(
				new RegExp(`\\b${envName}:\\s*1\\b`),
			);
		}
	});

	it('keeps the pull request template aligned with the complete documented slice gate set', () => {
		const requiredTemplateCommands = [
			...documentedSliceGateScripts.map(scriptName => `pnpm ${scriptName}`),
			'pnpm ci:similarity-check',
		];

		for (const command of requiredTemplateCommands) {
			expect(pullRequestTemplateText, `pull request template mentions ${command}`).toContain(command);
		}
	});

	it('does not leave stale pnpm script references in GitHub workflows', () => {
		for (const [fileName, workflowText] of workflowTexts) {
			for (const scriptName of extractWorkflowPnpmScriptReferences(workflowText)) {
				expect(
					rootScripts[scriptName],
					`.github/workflows/${fileName} references pnpm ${scriptName}`,
				).toBeTruthy();
			}
		}
	});
});
