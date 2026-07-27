// SPDX-License-Identifier: MIT

import { test } from '@playwright/test';
import { expectEditorHtmlIsParseable } from './helpers/classic-editor.js';
import { DIALOG_TRIGGER_CONTROLS, DEVELOPER_TOOLBAR_CONTROLS } from './helpers/developer-toolbar-controls.js';
import { MEGA_FEATURE_MATRIX, P_ALL_FEATURE_ROUNDS } from './helpers/feature-catalog.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';
import {
	bootEditor,
	clickPointerCenter,
	expectEditorEffects,
	expectToolbarIconVisible,
} from './helpers/toolbar-pointer.js';

const safeRounds = clampFeatureRounds(P_ALL_FEATURE_ROUNDS);
const repeatedCoverageTimeout = 45_000;

test.describe(`P0-P6 mega feature matrix (${P_ALL_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= safeRounds; round++) {
		const suffix = featureRoundSuffix(round, safeRounds);

		for (const probe of MEGA_FEATURE_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} — ${probe.title}${suffix}`, async ({ page }) => {
				test.setTimeout(repeatedCoverageTimeout);
				await bootEditor(page);
				await probe.run(page);
				await expectEditorEffects(page, probe.expect);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});

test.describe(`Developer toolbar presence sweep (${P_ALL_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= safeRounds; round++) {
		const suffix = featureRoundSuffix(round, safeRounds);

		test(`all developer toolbar controls are visible${suffix}`, async ({ page }) => {
			test.setTimeout(repeatedCoverageTimeout);
			await bootEditor(page);

			for (const label of DEVELOPER_TOOLBAR_CONTROLS) {
				await test.step(`toolbar control visible: ${label}`, async () => {
					const control = page
						.locator(`button[aria-label="${label}"], select[aria-label="${label}"]`)
						.first();
					await control.scrollIntoViewIfNeeded();
					await control.waitFor({ state: 'visible' });
					const box = await control.boundingBox();
					if (!box) throw new Error(`${label} has no layout box`);
					if (box.width <= 0 || box.height <= 0)
						throw new Error(`${label} has zero size (${box.width}×${box.height})`);
				});
			}
		});
	}
});

test.describe(`Dialog trigger icon sweep (${P_ALL_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= safeRounds; round++) {
		const suffix = featureRoundSuffix(round, safeRounds);

		test(`all dialog trigger icons are visible${suffix}`, async ({ page }) => {
			test.setTimeout(repeatedCoverageTimeout);
			await bootEditor(page);

			for (const trigger of DIALOG_TRIGGER_CONTROLS) {
				await test.step(`dialog trigger icon visible: ${trigger.label}`, async () => {
					await expectToolbarIconVisible(page.locator(trigger.selector), trigger.label);
				});
			}
		});
	}
});

test.describe(`Toolbar pointer click sanity (${P_ALL_FEATURE_ROUNDS} rounds)`, () => {
	const POINTER_SANITY_BUTTONS = [
		'Undo',
		'Redo',
		'Bold',
		'Italic',
		'Underline',
		'Strikethrough',
		'Subscript',
		'Superscript',
		'Code',
		'Block quote',
		'Horizontal line',
		'Increase indent',
		'Decrease indent',
		'Bulleted list',
		'Numbered list',
		'To-do list',
		'Legal-style list',
		'Insert 2×2 table',
		'Layout table',
	] as const;

	for (let round = 1; round <= safeRounds; round++) {
		const suffix = featureRoundSuffix(round, safeRounds);

		for (const label of POINTER_SANITY_BUTTONS) {
			test(`pointer click does not throw: ${label}${suffix}`, async ({ page }) => {
				test.setTimeout(repeatedCoverageTimeout);
				await bootEditor(page);
				const button = page.locator(`button[aria-label="${label}"]`).first();
				await clickPointerCenter(page, button);
			});
		}
	}
});
