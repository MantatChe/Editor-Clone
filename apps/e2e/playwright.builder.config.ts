// SPDX-License-Identifier: MIT

import { defineConfig, devices } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.EDITOR_CLONE_BUILDER_PORT ?? 4392);
const RETRIES = Number(process.env.PLAYWRIGHT_RETRIES ?? (process.env.CI ? 1 : 0));

export default defineConfig({
	testDir: './tests',
	timeout: 30_000,
	workers: Number(process.env.PLAYWRIGHT_WORKERS ?? 1),
	retries: RETRIES,
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	reporter: 'list',
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				headless: true,
			},
		},
	],
	use: {
		baseURL: `http://127.0.0.1:${PORT}`,
		headless: true,
		trace: 'on-first-retry',
	},
	webServer: {
		command: `pnpm --filter @editor-clone-app/editor-builder exec vite --host 127.0.0.1 --port ${PORT} --strictPort`,
		cwd: root,
		url: `http://127.0.0.1:${PORT}`,
		reuseExistingServer: process.env.EDITOR_CLONE_BUILDER_REUSE_EXISTING_SERVER === '1',
		timeout: 120_000,
	},
});
