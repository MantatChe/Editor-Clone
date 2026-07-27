// SPDX-License-Identifier: MIT

import { test } from '@playwright/test';
import { expectEditorHtmlIsParseable } from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';
import { SMOKE_POINTER_PROBES, SMOKE_POINTER_ROUNDS } from './helpers/smoke-pointer-catalog.js';
import { bootEditor, expectEditorEffects } from './helpers/toolbar-pointer.js';

const safeRounds = clampFeatureRounds(SMOKE_POINTER_ROUNDS);

test.describe(`Smoke scenarios via pointer (${SMOKE_POINTER_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= safeRounds; round++) {
		const suffix = featureRoundSuffix(round, safeRounds);

		for (const probe of SMOKE_POINTER_PROBES) {
			test(`${probe.phase}/smoke-pointer/${probe.id} — ${probe.title}${suffix}`, async ({ page }) => {
				if (probe.id === 'p6-upload-probe' || probe.id === 'p6-optimizer-crop') {
					await probe.run(page);
				} else {
					await bootEditor(page);
					await probe.run(page);
				}
				await expectEditorEffects(page, probe.expect);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});
