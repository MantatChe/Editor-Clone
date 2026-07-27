#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Shared Playwright entry for virtual-user + selection regression browser gate.
//
// This runner owns the Vite playground process instead of relying on
// Playwright's webServer hook. The long virtual-user gate intentionally creates
// many fresh browser contexts; on macOS we observed Playwright's webServer child
// disappearing mid-suite, which turned real regression tests into noisy
// ERR_CONNECTION_REFUSED failures. Keeping one explicit server here makes server
// lifecycle visible and keeps the tests focused on editor behavior.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const port = Number(process.env.EDITOR_CLONE_PLAYWRIGHT_PORT ?? process.env.PLAYWRIGHT_PORT ?? 4191);
const useExternalServer = process.env.EDITOR_CLONE_PLAYWRIGHT_EXTERNAL_SERVER === '1';

const specs = [
	'apps/e2e/tests/selection-regression.spec.ts',
	'apps/e2e/tests/p-monkey.spec.ts',
	'apps/e2e/tests/virtual-user-coverage.spec.ts',
	'apps/e2e/tests/virtual-user-model.spec.ts',
	'apps/e2e/tests/virtual-user-trace.spec.ts',
	'apps/e2e/tests/virtual-user-strict-undo.spec.ts',
	'apps/e2e/tests/user-flow-fuzz.spec.ts',
];

const playwrightArgs = [
	'exec',
	'playwright',
	'test',
	'--config',
	'apps/e2e/playwright.config.ts',
	...specs,
	'--project=chromium',
	'--workers=1',
	...process.argv.slice(2),
];

function sleep(ms) {
	return new Promise(resolveSleep => setTimeout(resolveSleep, ms));
}

async function waitForServer(url, timeoutMs = 120_000) {
	const startedAt = Date.now();
	let lastError = '';
	while (Date.now() - startedAt < timeoutMs) {
		try {
			const response = await fetch(url, { method: 'GET' });
			if (response.ok || response.status < 500) return;
			lastError = `HTTP ${response.status}`;
		} catch (error) {
			lastError = String(error?.message ?? error);
		}
		await sleep(250);
	}
	throw new Error(`Timed out waiting for playground at ${url}: ${lastError}`);
}

function spawnServer() {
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
			String(port),
			'--strictPort',
		],
		{
			cwd: root,
			stdio: ['ignore', 'pipe', 'pipe'],
			env: {
				...process.env,
				EDITOR_CLONE_E2E_DISABLE_HMR: '1',
			},
		},
	);
	child.stdout?.pipe(process.stdout);
	child.stderr?.pipe(process.stderr);
	return child;
}

async function stopServer(child) {
	if (!child || child.exitCode !== null || child.signalCode !== null) return;
	child.kill('SIGTERM');
	const stopped = await Promise.race([
		new Promise(resolveStopped => child.once('exit', () => resolveStopped(true))),
		sleep(5_000).then(() => false),
	]);
	if (!stopped && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
}

function runPlaywright() {
	const child = spawn('pnpm', playwrightArgs, {
		cwd: root,
		stdio: 'inherit',
		env: {
			...process.env,
			EDITOR_CLONE_PLAYWRIGHT_PORT: String(port),
			EDITOR_CLONE_PLAYWRIGHT_EXTERNAL_SERVER: '1',
		},
	});
	return new Promise(resolveRun => child.once('exit', code => resolveRun(code ?? 1)));
}

let server;
try {
	if (!useExternalServer) {
		server = spawnServer();
		let earlyExit;
		server.once('exit', (code, signal) => {
			earlyExit = { code, signal };
		});
		await waitForServer(`http://127.0.0.1:${port}/`);
		if (earlyExit) {
			throw new Error(
				`Playground exited before tests started: code=${earlyExit.code} signal=${earlyExit.signal}`,
			);
		}
	}
	const status = await runPlaywright();
	await stopServer(server);
	process.exit(status);
} catch (error) {
	await stopServer(server);
	console.error(error);
	process.exit(1);
}
