// SPDX-License-Identifier: MIT

import { test, type Page } from '@playwright/test';
import { expectEditorHtmlIsParseable } from './classic-editor.js';
import { bootEditor, expectEditorEffects, type EditorEffectExpectation } from './toolbar-pointer.js';

export interface ParseableMatrixProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

export function clampFeatureRounds(rounds: number): number {
	return Math.max(1, Math.floor(Number.isFinite(rounds) ? rounds : 1));
}

export function featureRoundSuffix(round: number, rounds: number): string {
	return rounds > 1 ? ` round ${round}/${rounds}` : '';
}

export function registerParseableFeatureMatrix(
	suiteTitle: string,
	rounds: number,
	matrix: readonly ParseableMatrixProbe[],
): void {
	const safeRounds = clampFeatureRounds(rounds);

	test.describe(suiteTitle, () => {
		for (let round = 1; round <= safeRounds; round++) {
			const suffix = featureRoundSuffix(round, safeRounds);

			for (const probe of matrix) {
				test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
					await bootEditor(page);
					await probe.run(page);
					await expectEditorEffects(page, probe.expect);
					await expectEditorHtmlIsParseable(page);
				});
			}
		}
	});
}
