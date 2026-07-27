#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Browser smoke gate runner. Local developer runs may skip with a clear
 * message when the Playwright Chromium bundle is not installed; CI and
 * release-style runs fail closed because a skipped browser gate is not
 * validation evidence.
 */

import { spawn, spawnSync, execSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import net from 'node:net';
import os, { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_PLAYWRIGHT_CONFIG = 'apps/e2e/playwright.config.ts';
const BUILDER_PLAYWRIGHT_CONFIG = 'apps/e2e/playwright.builder.config.ts';
const PROJECT = 'chromium';
const BASE_PLAYWRIGHT_PORT = Number(process.env.EDITOR_CLONE_PLAYWRIGHT_PORT ?? process.env.PLAYWRIGHT_PORT ?? 4191);
let activePlaywrightPort = BASE_PLAYWRIGHT_PORT;
const BASE_BUILDER_PORT = Number(process.env.EDITOR_CLONE_BUILDER_PORT ?? 4392);
let activeBuilderPort = BASE_BUILDER_PORT;
const P_ALL_FEATURE_ROUNDS = clampPositiveInteger(Number(process.env.P_ALL_FEATURE_ROUNDS ?? 10));
const BROWSER_SERVER_RECYCLE_CHUNKS = clampNonNegativeInteger(
	Number(process.env.EDITOR_CLONE_BROWSER_RECYCLE_SERVER_CHUNKS ?? 8),
);
const BROWSER_CHUNK_RETRIES = clampNonNegativeInteger(Number(process.env.EDITOR_CLONE_BROWSER_CHUNK_RETRIES ?? 1));

const BROWSER_GATE_CHUNKS = [
	...pAllFeatureChunks(),
	...phaseSmokeChunks(),
	...phaseFeatureChunks(),
	{
		name: 'editing, IME and visual regressions',
		recycleServerBefore: true,
		files: [
			'apps/e2e/tests/p-composition.spec.ts',
			'apps/e2e/tests/p-stack-all-features.spec.ts',
			'apps/e2e/tests/p-editing-semantics.spec.ts',
			'apps/e2e/tests/p-visual.spec.ts',
			'apps/e2e/tests/p-visual-regression.spec.ts',
		],
	},
	{
		name: 'Editor release-derived editing regression probes',
		recycleServerBefore: true,
		files: [
			'apps/e2e/tests/accessibility-audit.spec.ts',
			'apps/e2e/tests/contenteditable-behavior.spec.ts',
			'apps/e2e/tests/cross-feature-mixed.spec.ts',
			'apps/e2e/tests/data-roundtrip-regression.spec.ts',
			'apps/e2e/tests/format-combinations.spec.ts',
			'apps/e2e/tests/image-paste-resize-property.spec.ts',
			'apps/e2e/tests/ime-cjk-input.spec.ts',
			'apps/e2e/tests/issue-corpus-replay-p0.spec.ts',
			'apps/e2e/tests/pagination-property.spec.ts',
			'apps/e2e/tests/paste-property.spec.ts',
			'apps/e2e/tests/paste-wysiwyg-completeness.spec.ts',
			'apps/e2e/tests/reverse-row28929-invisible-shift-left.spec.ts',
			'apps/e2e/tests/reverse-row29673-unsafe-object-conversion.spec.ts',
			'apps/e2e/tests/reverse-row29674-paste-upload-failure-notification.spec.ts',
			'apps/e2e/tests/reverse-row29676-multiline-placeholder.spec.ts',
			'apps/e2e/tests/reverse-row29677-style-context-autohide.spec.ts',
			'apps/e2e/tests/reverse-row29678-paste-as-text.spec.ts',
			'apps/e2e/tests/reverse-row29680-animated-custom-emoticon.spec.ts',
			'apps/e2e/tests/reverse-row29687-interactive-form-input.spec.ts',
			'apps/e2e/tests/reverse-row29743-clipboard-toolbar-access.spec.ts',
			'apps/e2e/tests/reverse-row29730-container-aware-indent.spec.ts',
			'apps/e2e/tests/reverse-row29729-localized-date-time.spec.ts',
			'apps/e2e/tests/reverse-row29726-sticky-toolbar-boundary.spec.ts',
			'apps/e2e/tests/reverse-row29746-multilang-block-wrapper.spec.ts',
			'apps/e2e/tests/reverse-row29747-paste-scroll.spec.ts',
			'apps/e2e/tests/selection-regression.spec.ts',
			'apps/e2e/tests/video-embed-resize-property.spec.ts',
			'apps/e2e/tests/wysiwyg-workflow.spec.ts',
		],
	},
	{
		name: 'effect, performance and virtual-user browser probes',
		recycleServerBefore: true,
		files: [
			'apps/e2e/tests/effect-verification.spec.ts',
			'apps/e2e/tests/effect-verification-extended.spec.ts',
			'apps/e2e/tests/performance-benchmarks.spec.ts',
			'apps/e2e/tests/performance-deep.spec.ts',
			'apps/e2e/tests/virtual-rendering-stress.spec.ts',
			'apps/e2e/tests/virtual-rendering-verify.spec.ts',
			'apps/e2e/tests/virtual-user-coverage.spec.ts',
			'apps/e2e/tests/virtual-user-model.spec.ts',
			'apps/e2e/tests/virtual-user-strict-undo.spec.ts',
			'apps/e2e/tests/virtual-user-trace.spec.ts',
			'apps/e2e/tests/wysiwyg-visual-oracle.spec.ts',
		],
	},
	{
		name: 'property and fuzz browser probes',
		recycleServerBefore: true,
		files: [
			'apps/e2e/tests/fuzz-testing.spec.ts',
			'apps/e2e/tests/mega-fuzz.spec.ts',
			'apps/e2e/tests/mega-fuzz-million.spec.ts',
			'apps/e2e/tests/oracle-fuzz.spec.ts',
			'apps/e2e/tests/user-flow-fuzz.spec.ts',
		],
	},
	{
		name: 'P22 browser monkey fuzz',
		recycleServerBefore: true,
		files: ['apps/e2e/tests/p-monkey.spec.ts'],
	},
	{
		name: 'P20 accessibility browser probes',
		files: ['apps/e2e/tests/p20-accessibility.spec.ts'],
	},
	{
		name: 'P21 headless browser adapter probes',
		files: ['apps/e2e/tests/p21-headless.spec.ts'],
	},
	{
		name: 'mobile touch and Safari compatibility probes',
		recycleServerBefore: true,
		files: ['apps/e2e/tests/mobile-touch-safari.spec.ts'],
	},
	{
		name: 'smoke pointer feature probes',
		files: ['apps/e2e/tests/p-smoke-pointer.spec.ts'],
	},
	{
		name: 'toolbar dialog click regressions',
		files: ['apps/e2e/tests/toolbar-dialog-clicks.spec.ts'],
	},
	{
		name: 'toolbar dialog matrix',
		files: ['apps/e2e/tests/toolbar-dialog-matrix.spec.ts'],
	},
	{
		name: 'phase 23 editor builder regression',
		config: 'apps/e2e/playwright.builder.config.ts',
		recycleServerBefore: true,
		files: ['apps/e2e/tests/p23-builder.spec.ts'],
	},
];

function pAllFeatureChunks() {
	const pAllFile = 'apps/e2e/tests/p-all-features.spec.ts';
	if (P_ALL_FEATURE_ROUNDS === 1) {
		return [
			{
				name: 'p0-p6 mega feature matrix',
				files: [pAllFile],
			},
		];
	}
	return Array.from({ length: P_ALL_FEATURE_ROUNDS }, (_unused, index) => {
		const round = index + 1;
		const suffix = `round ${round}/${P_ALL_FEATURE_ROUNDS}`;
		// Preserve the full P0-P6 repeated matrix while keeping each Playwright
		// worker short-lived. A large Chromium session can starve keyboard input,
		// requestAnimationFrame, or page initialization on macOS long before it
		// finds a real assertion failure; these greps run the same titled tests in
		// smaller gate chunks without reducing coverage.
		return [
			...phaseFeatureProbeChunks(pAllFile, suffix),
			{
				name: `developer toolbar presence ${suffix}`,
				files: [pAllFile],
				grep: `all developer toolbar controls are visible ${suffix}`,
			},
			{
				name: `dialog trigger icon sweep ${suffix}`,
				files: [pAllFile],
				grep: `all dialog trigger icons are visible ${suffix}`,
			},
			...toolbarPointerChunks(pAllFile, suffix),
		];
	}).flat();
}

function phaseSmokeChunks() {
	const smokePhases = readdirSync(join(ROOT, 'apps/e2e/tests'))
		.map(name => /^p(\d+)-smoke\.spec\.ts$/.exec(name))
		.filter(Boolean)
		.map(match => Number(match[1]))
		.sort((a, b) => a - b);

	return smokePhases.map((phase, index) => ({
		name: `phase ${phase} smoke suite`,
		files: [`apps/e2e/tests/p${phase}-smoke.spec.ts`],
		recycleServerBefore: index === 0,
	}));
}

function phaseFeatureProbeChunks(pAllFile, suffix) {
	return [0, 1, 2, 3, 4, 5, 6].map(phase => ({
		name: `p${phase} feature probes ${suffix}`,
		files: [pAllFile],
		grep: `P${phase}(\\+P[0-9])?/(S[0-9]|combo|toggle).*${suffix}`,
	}));
}

function toolbarPointerChunks(pAllFile, suffix) {
	return [
		['Undo', 'Redo', 'Bold', 'Italic', 'Underline', 'Strikethrough'],
		['Subscript', 'Superscript', 'Code', 'Block quote', 'Horizontal line'],
		['Increase indent', 'Decrease indent', 'Bulleted list', 'Numbered list', 'To-do list'],
		['Legal-style list', 'Insert 2×2 table', 'Layout table'],
	].map((labels, index) => ({
		name: `toolbar pointer click sanity ${index + 1}/4 ${suffix}`,
		files: [pAllFile],
		grep: `pointer click does not throw: (${labels.join('|')}) ${suffix}`,
	}));
}

function phaseFeatureChunks() {
	const featurePhases = readdirSync(join(ROOT, 'apps/e2e/tests'))
		.map(name => /^p(\d+)-features\.spec\.ts$/.exec(name))
		.filter(Boolean)
		.map(match => Number(match[1]))
		.filter(phase => phase >= 7)
		.sort((a, b) => a - b);

	return featurePhases.map(phase => {
		return {
			name: `phase ${phase} feature suite`,
			files: [`apps/e2e/tests/p${phase}-features.spec.ts`],
			// Later phase suites are intentionally large repeated browser matrices.
			// Restart the Vite playground before each one so failures stay tied to
			// editor behavior instead of long-lived dev-server/module-graph fatigue.
			recycleServerBefore: true,
		};
	});
}

function clampPositiveInteger(value) {
	return Math.max(1, Math.floor(Number.isFinite(value) ? value : 1));
}

function clampNonNegativeInteger(value) {
	return Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
}

function cacheHasChromium() {
	const candidates = [
		join(homedir(), '.cache', 'ms-playwright'),
		join(homedir(), 'Library', 'Caches', 'ms-playwright'),
	];
	if (process.env.PLAYWRIGHT_BROWSERS_PATH) {
		candidates.unshift(process.env.PLAYWRIGHT_BROWSERS_PATH);
	}
	for (const dir of candidates) {
		if (!existsSync(dir)) continue;
		try {
			if (readdirSync(dir).some(name => name.startsWith('chromium'))) {
				return true;
			}
		} catch {
			// ignore unreadable cache dir
		}
	}
	return false;
}

function dryRunShowsInstalled() {
	try {
		execSync('pnpm exec playwright --version', { cwd: ROOT, stdio: 'pipe' });
		const out = execSync('pnpm exec playwright install chromium --dry-run', {
			cwd: ROOT,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe'],
		});
		const lower = out.toLowerCase();
		if (lower.includes('already installed') || lower.includes('0 browsers')) {
			return true;
		}
		if (lower.includes('will install') || lower.includes('download')) {
			return false;
		}
	} catch {
		return false;
	}
	return false;
}

function chromiumAvailable() {
	return cacheHasChromium() || dryRunShowsInstalled();
}

/**
 * Node 25 on macOS Tahoe (Darwin 25) returns os.cpus() === [], so Playwright's
 * calculatePlatform() mis-detects arm64 hosts as Intel and looks for the wrong
 * chromium-headless-shell bundle. See https://github.com/microsoft/playwright/issues/38043
 * TODO: remove when Playwright >=1.61 (or upstream fix) detects mac26-arm64 correctly.
 */
function applyMacOsTahoePlatformOverride() {
	if (process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE) return;
	if (process.platform !== 'darwin') return;
	if (!os.release().startsWith('25.')) return;
	if (os.arch() !== 'arm64') return;
	process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = 'mac26-arm64';
}

async function main() {
	applyMacOsTahoePlatformOverride();

	if (!chromiumAvailable()) {
		const message = "[test:browser] Chromium missing — run 'pnpm setup:browser' to enable";
		if (mustRunBrowserGate()) {
			console.error(`${message}. CI/release browser gates fail closed.`);
			process.exit(1);
		}
		console.warn(`${message}. Local developer run skipped.`);
		process.exit(0);
	}

	const extraArgs = normalizeExtraArgs(process.argv.slice(2));
	const useSingleRunner = process.env.EDITOR_CLONE_BROWSER_SINGLE_RUN === '1';
	const chunks =
		useSingleRunner || extraArgs.length > 0
			? [{ name: 'complete browser gate', config: DEFAULT_PLAYWRIGHT_CONFIG, files: [] }]
			: BROWSER_GATE_CHUNKS;

	let sharedServer = await startSharedPlaygroundServer();
	let chunksSinceServerStart = 0;
	try {
		for (const chunk of chunks) {
			if (
				shouldRecycleServerBeforeChunk(chunk, chunksSinceServerStart) &&
				sharedServer !== null &&
				process.env.EDITOR_CLONE_BROWSER_RUNNER_EXTERNAL_SERVER !== '1'
			) {
				console.log(`\n[test:browser] recycling playground before ${chunk.name}`);
				sharedServer = await restartSharedPlaygroundServer(sharedServer);
				chunksSinceServerStart = 0;
			}
			console.log(`\n[test:browser] ${chunk.name}`);
			const { status, recovered } = await runBrowserChunkWithRetry(chunk, extraArgs, {
				sharedServer,
				restartSharedServer: async () => {
					sharedServer = await restartSharedPlaygroundServer(sharedServer);
					chunksSinceServerStart = 0;
				},
			});
			if (status !== 0) {
				process.exitCode = status;
				return;
			}
			if (recovered) {
				console.warn(`[test:browser] ${chunk.name} recovered after retry; same tests ran, coverage unchanged.`);
			}
			chunksSinceServerStart += 1;
		}
	} finally {
		await stopSharedPlaygroundServer(sharedServer);
	}
}

async function runBrowserChunkWithRetry(chunk, extraArgs, context) {
	const maxAttempts = BROWSER_CHUNK_RETRIES + 1;
	let lastStatus = 1;

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		if (attempt > 1) {
			if (context.sharedServer !== null && process.env.EDITOR_CLONE_BROWSER_RUNNER_EXTERNAL_SERVER !== '1') {
				console.warn(
					`[test:browser] retrying ${chunk.name} attempt ${attempt}/${maxAttempts} after restarting playground`,
				);
				await context.restartSharedServer();
			} else {
				console.warn(`[test:browser] retrying ${chunk.name} attempt ${attempt}/${maxAttempts}`);
			}
		}

		await prepareChunkPorts(chunk);
		lastStatus = runPlaywrightChunk(chunk, extraArgs);
		if (lastStatus === 0) {
			return { status: lastStatus, recovered: attempt > 1 };
		}
		if (attempt < maxAttempts) {
			console.warn(`[test:browser] ${chunk.name} failed on attempt ${attempt}/${maxAttempts}`);
		}
	}

	return { status: lastStatus, recovered: false };
}

function runPlaywrightChunk(chunk, extraArgs) {
	const env = {
		...process.env,
		EDITOR_CLONE_PLAYWRIGHT_EXTERNAL_SERVER: '1',
		EDITOR_CLONE_PLAYWRIGHT_PORT: String(activePlaywrightPort),
	};
	if (usesBuilderWebServer(chunk)) {
		env.EDITOR_CLONE_BUILDER_PORT = String(activeBuilderPort);
	}
	const result = spawnSync(
		'pnpm',
		[
			'exec',
			'playwright',
			'test',
			'--config',
			chunk.config ?? DEFAULT_PLAYWRIGHT_CONFIG,
			...chunk.files,
			...extraArgs,
			'--project',
			PROJECT,
			...(chunk.grep ? ['--grep', chunk.grep] : []),
		],
		{
			cwd: ROOT,
			stdio: 'inherit',
			env,
		},
	);
	return result.status ?? 1;
}

async function prepareChunkPorts(chunk) {
	if (usesBuilderWebServer(chunk)) {
		await selectIsolatedBuilderPort();
	}
}

function usesBuilderWebServer(chunk) {
	return (chunk.config ?? DEFAULT_PLAYWRIGHT_CONFIG) === BUILDER_PLAYWRIGHT_CONFIG;
}

function shouldRecycleServerBeforeChunk(chunk, chunksSinceServerStart) {
	if (chunk.recycleServerBefore) return chunksSinceServerStart > 0;
	return BROWSER_SERVER_RECYCLE_CHUNKS > 0 && chunksSinceServerStart >= BROWSER_SERVER_RECYCLE_CHUNKS;
}

function normalizeExtraArgs(args) {
	return args[0] === '--' ? args.slice(1) : args;
}

function mustRunBrowserGate() {
	return (
		process.env.CI === 'true' ||
		process.env.GITHUB_ACTIONS === 'true' ||
		process.env.GITHUB_REF_PROTECTED === 'true' ||
		process.env.EDITOR_CLONE_REQUIRE_BROWSER === '1' ||
		process.env.EDITOR_CLONE_RELEASE === '1'
	);
}

async function startSharedPlaygroundServer() {
	if (process.env.EDITOR_CLONE_BROWSER_RUNNER_EXTERNAL_SERVER === '1') {
		await waitForServer(getPlaywrightUrl(), 120_000);
		return null;
	}

	if (await selectIsolatedPlaygroundPort()) return null;

	console.log(`[test:browser] starting playground at ${getPlaywrightUrl()}`);
	const child = spawnPlaygroundServer();
	await waitForServer(getPlaywrightUrl(), 120_000);
	return child;
}

async function selectIsolatedPlaygroundPort() {
	for (let attempts = 0; attempts < 50; attempts++) {
		const playwrightUrl = getPlaywrightUrl();
		if (!(await isServerReady(playwrightUrl))) return false;
		if (process.env.EDITOR_CLONE_BROWSER_REUSE_EXISTING_SERVER === '1') {
			console.log(`[test:browser] reusing explicitly requested playground at ${playwrightUrl}`);
			return true;
		}
		if (process.env.EDITOR_CLONE_BROWSER_FIXED_PORT === '1') {
			throw new Error(
				`[test:browser] ${playwrightUrl} is already serving content. ` +
					'Unset EDITOR_CLONE_BROWSER_FIXED_PORT, stop that server, or set EDITOR_CLONE_BROWSER_REUSE_EXISTING_SERVER=1 explicitly.',
			);
		}
		console.log(`[test:browser] ${playwrightUrl} already serves content; using an isolated runner port instead.`);
		advanceSharedPlaygroundPort();
	}
	throw new Error('[test:browser] unable to find a free isolated playground port after 50 attempts');
}

function spawnPlaygroundServer() {
	const child = spawn(
		'pnpm',
		[
			'--filter',
			'@editor-clone-app/playground',
			'exec',
			'vite',
			'--host',
			'127.0.0.1',
			'--port',
			String(activePlaywrightPort),
			'--strictPort',
		],
		{
			cwd: ROOT,
			stdio: ['ignore', 'pipe', 'pipe'],
			env: {
				...process.env,
				EDITOR_CLONE_E2E_DISABLE_HMR: '1',
			},
		},
	);
	child.stdout?.on('data', chunk => process.stdout.write(`[WebServer] ${chunk}`));
	child.stderr?.on('data', chunk => process.stderr.write(`[WebServer] ${chunk}`));
	child.on('exit', (code, signal) => {
		if (code !== null && code !== 0) {
			console.error(`[test:browser] playground exited with code ${code}`);
		} else if (signal && !child.killed) {
			console.error(`[test:browser] playground exited via ${signal}`);
		}
	});
	return child;
}

async function stopSharedPlaygroundServer(child) {
	if (!child) return;
	if (child.exitCode !== null || child.signalCode !== null) return;
	await new Promise(resolve => {
		const timer = setTimeout(() => {
			if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
			resolve();
		}, 5_000);
		child.once('exit', () => {
			clearTimeout(timer);
			resolve();
		});
		child.kill('SIGTERM');
	});
}

async function restartSharedPlaygroundServer(child) {
	await stopSharedPlaygroundServer(child);
	advanceSharedPlaygroundPort();
	return startSharedPlaygroundServer();
}

function getPlaywrightUrl() {
	return `http://127.0.0.1:${activePlaywrightPort}`;
}

function advanceSharedPlaygroundPort() {
	if (process.env.EDITOR_CLONE_BROWSER_RUNNER_EXTERNAL_SERVER === '1') return;
	if (process.env.EDITOR_CLONE_BROWSER_FIXED_PORT === '1') return;
	activePlaywrightPort += 1;
	console.log(`[test:browser] next playground port: ${activePlaywrightPort}`);
}

async function selectIsolatedBuilderPort() {
	for (let attempts = 0; attempts < 50; attempts++) {
		if (await isTcpPortAvailable(activeBuilderPort)) {
			if (activeBuilderPort !== BASE_BUILDER_PORT) {
				console.log(`[test:browser] using isolated builder port: ${activeBuilderPort}`);
			}
			return;
		}
		if (process.env.EDITOR_CLONE_BUILDER_FIXED_PORT === '1') {
			throw new Error(
				`[test:browser] builder port ${activeBuilderPort} is already in use. ` +
					'Unset EDITOR_CLONE_BUILDER_FIXED_PORT, stop that server, or set EDITOR_CLONE_BUILDER_REUSE_EXISTING_SERVER=1 explicitly.',
			);
		}
		console.log(
			`[test:browser] builder port ${activeBuilderPort} is already in use; using an isolated builder port instead.`,
		);
		activeBuilderPort += 1;
	}
	throw new Error('[test:browser] unable to find a free isolated builder port after 50 attempts');
}

async function isTcpPortAvailable(port) {
	return new Promise(resolve => {
		const server = net.createServer();
		server.unref();
		server.once('error', () => {
			resolve(false);
		});
		server.listen({ host: '127.0.0.1', port }, () => {
			server.close(() => resolve(true));
		});
	});
}

async function waitForServer(url, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	let lastError;
	while (Date.now() < deadline) {
		if (await isServerReady(url)) return;
		lastError = new Error(`No HTTP 2xx/3xx response from ${url}`);
		await sleep(250);
	}
	throw lastError ?? new Error(`Timed out waiting for ${url}`);
}

async function isServerReady(url) {
	try {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 1_000);
		const response = await fetch(url, {
			method: 'GET',
			signal: controller.signal,
		});
		clearTimeout(timer);
		return response.status >= 200 && response.status < 400;
	} catch {
		return false;
	}
}

async function sleep(ms) {
	await new Promise(resolve => setTimeout(resolve, ms));
}

main().catch(error => {
	console.error(error);
	process.exit(1);
});
