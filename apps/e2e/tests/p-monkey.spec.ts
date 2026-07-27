// SPDX-License-Identifier: MIT
// State-machine virtual user fuzz — observe → choose action → real input → assert.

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
import {
	formatTraceForFailure,
	installSemanticRecorder,
	readSemanticTrace,
	runVirtualUser,
	serializeSemanticTrace,
	VIRTUAL_USER_START_HTML,
	type VirtualUserFailureError,
} from './helpers/virtual-user/index.js';

const RECORD_SEMANTIC = process.env.VIRTUAL_USER_RECORD_SEMANTIC !== '0';

const P_MONKEY_SEQUENCES = Math.max(1, Math.floor(Number(process.env.P_MONKEY_SEQUENCES ?? 5)));
const P_MONKEY_STEPS = Math.max(
	10,
	Math.floor(Number(process.env.P_MONKEY_STEPS ?? Number(process.env.P_MONKEY_ACTIONS ?? 45))),
);
const P_MONKEY_SEED = Math.floor(Number(process.env.P_MONKEY_SEED ?? 22_003));
const STRICT_SELECTION = process.env.VIRTUAL_USER_STRICT_SELECTION === '1';
const REQUIRE_COVERAGE = process.env.VIRTUAL_USER_REQUIRE_COVERAGE !== '0';
const MONKEY_PROBES = process.env.P_MONKEY_PROBES === '1';
const MONKEY_DEMO = MONKEY_PROBES ? `${CLASSIC_DEMO}?probes=1&p14Panels=1` : `${CLASSIC_DEMO}?p14Panels=1`;

test.use({ trace: 'retain-on-failure' });

test.describe('P22 virtual-user fuzz', () => {
	test.setTimeout(120_000);
	for (let sequence = 1; sequence <= P_MONKEY_SEQUENCES; sequence++) {
		test(`P22/S03/virtual-user-sequence-${sequence} - observe/choose/act keeps editor valid`, async ({ page }, testInfo) => {
			const seed = P_MONKEY_SEED + sequence;
			const { consoleErrors } = attachPageDiagnostics(page);

			if (RECORD_SEMANTIC) await installSemanticRecorder(page);
			await waitForClassicEditor(page, MONKEY_DEMO);
			await setData(page, VIRTUAL_USER_START_HTML);

			try {
				const result = await runVirtualUser({
					page,
					seed,
					maxSteps: P_MONKEY_STEPS,
					recordSemantic: RECORD_SEMANTIC,
					strictSelection: STRICT_SELECTION,
					requireCoverageQuotas: REQUIRE_COVERAGE,
					assertInvariants: async p => {
						await assertFuzzRoundHealth(p, consoleErrors);
					},
				});

				await flushEditorCommands(page);
				await expectEditorHtmlIsParseable(page);
				await expect.poll(() => getData(page)).not.toContain('undefined');

				testInfo.annotations.push({
					type: 'virtual-user-trace',
					description: formatTraceForFailure(result),
				});
				testInfo.annotations.push({
					type: 'virtual-user-coverage',
					description: result.coverageSummary,
				});
			} catch (error) {
				const failure = error as VirtualUserFailureError;
				if (failure?.trace) {
					await testInfo.attach(`virtual-user-seed-${seed}-trace.txt`, {
						body: `${failure.message}\n\nFull trace:\n${formatTraceForFailure({ seed, trace: failure.trace })}`,
						contentType: 'text/plain',
					});
				}
				if (RECORD_SEMANTIC) {
					try {
						const semantic = await readSemanticTrace(page);
						await testInfo.attach(`virtual-user-seed-${seed}-semantic.json`, {
							body: serializeSemanticTrace({
								seed,
								recordedAt: new Date().toISOString(),
								operations: semantic,
							}),
							contentType: 'application/json',
						});
					} catch {
						// Page may already be closed on timeout or hard crash.
					}
				}
				throw error;
			}
		});
	}
});
