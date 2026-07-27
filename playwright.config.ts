// SPDX-License-Identifier: MIT

import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: './apps/e2e',
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	workers: process.env.CI ? 2 : undefined,
	reporter: 'list',
	use: {
		baseURL: 'http://127.0.0.1:4312',
		trace: 'on-first-retry',
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				// Prefer system Chrome when Playwright browser bundles are not installed.
				channel: process.env.PW_CHANNEL ?? 'chrome',
			},
		},
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] } },
		{ name: 'webkit', use: { ...devices['Desktop Safari'] } },
		{ name: 'iphone', use: { ...devices['iPhone 15 Pro'] } },
		{ name: 'pixel', use: { ...devices['Pixel 8'] } },
	],
	webServer: {
		command: 'pnpm exec vite --config apps/playground/slices/P0-S12/vite.config.ts --host 127.0.0.1',
		url: 'http://127.0.0.1:4312',
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
	},
});
