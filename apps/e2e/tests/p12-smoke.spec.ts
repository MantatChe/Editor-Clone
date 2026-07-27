// SPDX-License-Identifier: MIT

import { test } from '@playwright/test';
import { expectEditorHtmlIsParseable } from './helpers/classic-editor.js';
import { P12_FEATURE_MATRIX } from './helpers/feature-catalog-p12.js';
import { bootEditor, expectEditorEffects } from './helpers/toolbar-pointer.js';

const P12_SMOKE_IDS = [
	'text-part-language-dropdown-ltr',
	'word-count-real-typing',
	'document-title-auto-heading-and-input',
	'document-title-full-page-head-sync',
	'email-helper-command-prepares-existing-table',
] as const;

test.describe('P12 phase smoke — language, word count, title, email helper', () => {
	for (const id of P12_SMOKE_IDS) {
		const probe = P12_FEATURE_MATRIX.find(item => item.id === id);
		if (!probe) throw new Error(`Missing P12 smoke probe ${id}`);

		test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}`, async ({ page }) => {
			await bootEditor(page);
			await probe.run(page);
			await expectEditorEffects(page, probe.expect);
			await expectEditorHtmlIsParseable(page);
		});
	}
});
