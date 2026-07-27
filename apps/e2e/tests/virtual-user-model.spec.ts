// SPDX-License-Identifier: MIT
// fast-check asyncModelRun over real Playwright input paths.

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { assertFuzzRoundHealth, attachPageDiagnostics } from './helpers/fuzz-harness.js';
import { runModelFuzz, VIRTUAL_USER_START_HTML } from './helpers/virtual-user/index.js';

const MODEL_SEED = Math.floor(Number(process.env.VIRTUAL_USER_MODEL_SEED ?? 55_001));
const MODEL_COMMANDS = Math.max(6, Math.floor(Number(process.env.VIRTUAL_USER_MODEL_COMMANDS ?? 16)));
const MODEL_DEMO = `${CLASSIC_DEMO}?p14Panels=1`;

test.use({ trace: 'retain-on-failure' });

test.describe('Virtual user fast-check model', () => {
	test.setTimeout(90_000);
	test('asyncModelRun command sequences keep editor valid', async ({ page }, testInfo) => {
		const seed = MODEL_SEED;
		const { consoleErrors } = attachPageDiagnostics(page);
		await waitForClassicEditor(page, MODEL_DEMO);
		await setData(page, VIRTUAL_USER_START_HTML);

		try {
			await runModelFuzz({
				page,
				seed,
				maxCommands: MODEL_COMMANDS,
				assertInvariants: async p => {
					await assertFuzzRoundHealth(p, consoleErrors);
				},
			});

			await flushEditorCommands(page);
			await expectEditorHtmlIsParseable(page);
			await expect.poll(() => getData(page)).not.toContain('undefined');

			testInfo.annotations.push({
				type: 'model-fuzz',
				description: `seed=${seed} maxCommands=${MODEL_COMMANDS}`,
			});
		} catch (error) {
			await testInfo.attach(`model-fuzz-seed-${seed}.txt`, {
				body: `fast-check asyncModelRun failed (seed=${seed}, maxCommands=${MODEL_COMMANDS})\n\n${String(
					(error as Error).message ?? error,
				)}`,
				contentType: 'text/plain',
			});
			throw error;
		}
	});
});
