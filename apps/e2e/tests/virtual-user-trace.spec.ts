// SPDX-License-Identifier: MIT
// Record semantic traces during virtual-user runs and replay with variations.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	flushEditorCommands,
	getData,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { assertFuzzRoundHealth, attachPageDiagnostics } from './helpers/fuzz-harness.js';
import {
	actionTraceToSemanticOperations,
	formatTraceForFailure,
	installSemanticRecorder,
	readSemanticTrace,
	replaySemanticTrace,
	runVirtualUser,
	serializeSemanticTrace,
	VIRTUAL_USER_START_HTML,
	type VirtualUserFailureError,
} from './helpers/virtual-user/index.js';

const TRACE_PROBES = process.env.VIRTUAL_USER_TRACE_PROBES === '1';
const TRACE_DEMO = TRACE_PROBES ? `${CLASSIC_DEMO}?probes=1&p14Panels=1` : `${CLASSIC_DEMO}?p14Panels=1`;
const RECORD_STEPS = Math.max(8, Math.floor(Number(process.env.VIRTUAL_USER_RECORD_STEPS ?? 30)));
const RECORD_REQUIRE_COVERAGE = process.env.VIRTUAL_USER_RECORD_REQUIRE_COVERAGE === '1';
const REPLAY_SEED = Math.floor(Number(process.env.VIRTUAL_USER_REPLAY_SEED ?? 88_001));
const RECORD_SEED = Math.floor(Number(process.env.VIRTUAL_USER_RECORD_SEED ?? 77_001));
const RECORD_TO_DISK = process.env.VIRTUAL_USER_RECORD === '1';
const FIXTURE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures/virtual-user-traces');

test.use({ trace: 'retain-on-failure' });

test.describe('Virtual user semantic trace', () => {
	test('records semantic operations (no body) during virtual-user session', async ({ page }, testInfo) => {
		test.setTimeout(180_000);
		const { consoleErrors } = attachPageDiagnostics(page);
		await installSemanticRecorder(page);
		await waitForClassicEditor(page, TRACE_DEMO);
		await setData(page, VIRTUAL_USER_START_HTML);

		const result = await runVirtualUser({
			page,
			seed: RECORD_SEED,
			maxSteps: RECORD_STEPS,
			recordSemantic: true,
			requireCoverageQuotas: RECORD_REQUIRE_COVERAGE,
			assertActionOutcomes: true,
			assertInvariants: async p => {
				await flushEditorCommands(p);
			},
		});

		const semantic = result.semanticTrace ?? (await readSemanticTrace(page));
		expect(semantic.length).toBeGreaterThan(0);
		for (const op of semantic) {
			expect(op).not.toHaveProperty('data');
			expect(op).not.toHaveProperty('text');
			expect(op.blockType).toBeTruthy();
		}

		testInfo.annotations.push({
			type: 'virtual-user-coverage',
			description: result.coverageSummary,
		});

		const corpus = {
			seed: RECORD_SEED,
			recordedAt: new Date().toISOString(),
			actionTrace: formatTraceForFailure(result),
			operations: semantic,
		};

		await testInfo.attach('semantic-trace.json', {
			body: serializeSemanticTrace({ seed: RECORD_SEED, recordedAt: corpus.recordedAt, operations: semantic }),
			contentType: 'application/json',
		});

		if (RECORD_TO_DISK) {
			mkdirSync(FIXTURE_DIR, { recursive: true });
			writeFileSync(
				resolve(FIXTURE_DIR, `recorded-${RECORD_SEED}.json`),
				serializeSemanticTrace({ seed: RECORD_SEED, recordedAt: corpus.recordedAt, operations: semantic }),
			);
		}
	});

	test('replays recorded semantic trace with remapped blocks and injected undo', async ({ page }, testInfo) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await installSemanticRecorder(page);
		await waitForClassicEditor(page, TRACE_DEMO);
		await setData(page, '<p>Replay base</p><p>Second block</p>');

		// Record a short live trace in-test (self-contained, no fixture file required).
		const recorded = await runVirtualUser({
			page,
			seed: RECORD_SEED + 1,
			maxSteps: Math.min(12, RECORD_STEPS),
			recordSemantic: true,
			assertInvariants: async p => {
				await assertFuzzRoundHealth(p, consoleErrors);
			},
		});

		const operations =
			recorded.semanticTrace ??
			actionTraceToSemanticOperations(
				recorded.trace.map(entry => ({
					step: entry.step,
					name: entry.name,
					stateBefore: entry.stateBefore,
				})),
			);

		await setData(page, '<p>Fresh replay doc</p><h2>Heading</h2><p>More text here</p>');
		await flushEditorCommands(page);

		const replay = await replaySemanticTrace(
			page,
			{ seed: REPLAY_SEED, recordedAt: new Date().toISOString(), operations },
			{ seed: REPLAY_SEED, remapBlocks: true, injectUndoEvery: 4 },
		);

		expect(replay.stepsRun).toBeGreaterThan(0);
		await assertFuzzRoundHealth(page, consoleErrors);
		await expect.poll(() => getData(page)).not.toContain('undefined');

		testInfo.annotations.push({
			type: 'replay-summary',
			description: `replay steps=${replay.stepsRun} skipped=${replay.skipped} seed=${REPLAY_SEED}`,
		});
	});

	test('failure attaches seed, action trace, and semantic trace', async ({ page }, testInfo) => {
		attachPageDiagnostics(page);
		await installSemanticRecorder(page);
		await waitForClassicEditor(page, TRACE_DEMO);
		await setData(page, '<p>Fail probe</p>');

		let capturedFailure: VirtualUserFailureError | null = null;
		let capturedSemanticLength = 0;

		try {
			await runVirtualUser({
				page,
				seed: 1,
				maxSteps: 3,
				recordSemantic: true,
				assertInvariants: async () => {
					throw new Error('forced invariant failure for artifact test');
				},
			});
		} catch (error) {
			capturedFailure = error as VirtualUserFailureError;
			await testInfo.attach('failure-action-trace.txt', {
				body: formatTraceForFailure({ seed: capturedFailure.seed, trace: capturedFailure.trace }),
				contentType: 'text/plain',
			});
			const semantic = await readSemanticTrace(page);
			capturedSemanticLength = semantic.length;
			await testInfo.attach('failure-semantic-trace.json', {
				body: JSON.stringify(semantic, null, 2),
				contentType: 'application/json',
			});

			if (process.env.VIRTUAL_USER_FORCE_FAIL) {
				throw error;
			}
		}

		expect(capturedFailure?.seed).toBe(1);
		expect(capturedFailure?.trace.length).toBeGreaterThan(0);
		expect(capturedSemanticLength).toBeGreaterThanOrEqual(0);
	});
});
