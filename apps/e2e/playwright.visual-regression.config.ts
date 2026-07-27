// SPDX-License-Identifier: MIT

import baseConfig from './playwright.config.js';
import { defineConfig } from '@playwright/test';

export default defineConfig(baseConfig, {
	snapshotPathTemplate: '{testDir}/../visual-baselines/{testFilePath}/{arg}-{projectName}-{platform}{ext}',
});
