// SPDX-License-Identifier: MIT

import { defineConfig, devices } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.EDITOR_CLONE_PLAYWRIGHT_PORT ?? process.env.PLAYWRIGHT_PORT ?? 4191);
const RETRIES = Number(process.env.PLAYWRIGHT_RETRIES ?? (process.env.CI ? 1 : 0));
const USE_EXTERNAL_SERVER = process.env.EDITOR_CLONE_PLAYWRIGHT_EXTERNAL_SERVER === '1';

export default defineConfig({
	testDir: './tests',
	// The full browser gate runs hundreds of fresh page boots against one local
	// Vite playground. On macOS the server can occasionally stall a navigation
	// for >10s while still being healthy; keep assertions strict but give the
	// boot helper enough time to retry real browser navigation before failing.
	timeout: Number(process.env.PLAYWRIGHT_TEST_TIMEOUT ?? 45_000),
	// Keep the long local browser gate deterministic: the Vite playground can
	// starve or drop pages under parallel matrix pressure on macOS. Override with
	// PLAYWRIGHT_WORKERS=N only when the host has been proven stable.
	workers: Number(process.env.PLAYWRIGHT_WORKERS ?? 1),
	retries: RETRIES,
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	reporter: [
		['list'],
		['html', { open: 'never', outputFolder: './test-reports' }],
		['json', { outputFile: './test-reports/results.json' }],
	],
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				headless: true,
				channel: process.env.PW_CHANNEL ?? 'chrome',
			},
		},
		...(process.env.CROSS_BROWSER === '1'
			? [
					{
						name: 'firefox',
						use: {
							...devices['Desktop Firefox'],
							headless: true,
						},
					},
					{
						name: 'webkit',
						use: {
							...devices['Desktop Safari'],
							headless: true,
							navigationTimeout: 30_000,
							actionTimeout: 15_000,
						},
						timeout: 60_000,
					},
				]
			: []),
	],
	outputDir: './test-results',
	use: {
		baseURL: `http://127.0.0.1:${PORT}`,
		headless: true,
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		video: process.env.CI ? 'retain-on-failure' : 'off',
	},
	...(USE_EXTERNAL_SERVER
		? {}
		: {
				webServer: {
					command: `pnpm --filter @editor-clone-app/playground exec vite --host 127.0.0.1 --port ${PORT} --strictPort`,
					cwd: root,
					env: {
						...process.env,
						EDITOR_CLONE_E2E_DISABLE_HMR: '1',
					},
					stdout: 'pipe',
					stderr: 'pipe',
					url: `http://127.0.0.1:${PORT}`,
					reuseExistingServer: !process.env.CI,
					timeout: 120_000,
				},
			}),
});
