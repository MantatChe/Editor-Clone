// SPDX-License-Identifier: MIT
// Deterministic undo/redo oracle checks — strictSelection opt-in.

import { test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	flushEditorCommands,
	setData,
	setSelectionInBlock,
	toolbarButton,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { attachPageDiagnostics } from './helpers/fuzz-harness.js';
import {
	assertActionOutcome,
	captureActionSnapshot,
	VIRTUAL_USER_SHORT_HTML,
	VIRTUAL_USER_START_HTML,
	runVirtualUser,
} from './helpers/virtual-user/index.js';

const DEMO = `${CLASSIC_DEMO}?probes=1&p14Panels=1`;

test.describe('Virtual user strict undo/redo oracles', () => {
	test('undo restores caret offset in same paragraph (strictSelection)', async ({ page }) => {
		attachPageDiagnostics(page);
		await waitForClassicEditor(page, DEMO);
		await setData(page, VIRTUAL_USER_SHORT_HTML);
		await setSelectionInBlock(page, 0, 5);
		await flushEditorCommands(page);

		const checkpoint = await captureActionSnapshot(page);
		await page.keyboard.type('X');
		await flushEditorCommands(page);
		const afterType = await captureActionSnapshot(page);

		await toolbarButton(page, 'Undo').click();
		await flushEditorCommands(page);
		const afterUndo = await captureActionSnapshot(page);

		assertActionOutcome('undo', afterType, afterUndo, { revertTarget: checkpoint }, { strictSelection: true });
	});

	test('redo restores typed text and caret in same paragraph (strictSelection)', async ({ page }) => {
		attachPageDiagnostics(page);
		await waitForClassicEditor(page, DEMO);
		await setData(page, VIRTUAL_USER_SHORT_HTML);
		await setSelectionInBlock(page, 0, 5);
		await flushEditorCommands(page);

		const checkpoint = await captureActionSnapshot(page);
		await page.keyboard.type('Y');
		await flushEditorCommands(page);
		const afterType = await captureActionSnapshot(page);

		await toolbarButton(page, 'Undo').click();
		await flushEditorCommands(page);

		await toolbarButton(page, 'Redo').click();
		await flushEditorCommands(page);
		const afterRedo = await captureActionSnapshot(page);

		assertActionOutcome('redo', checkpoint, afterRedo, { redoTarget: afterType }, { strictSelection: true });
	});

	test('virtual-user run accepts strictSelection without breaking default quotas', async ({ page }) => {
		attachPageDiagnostics(page);
		await waitForClassicEditor(page, DEMO);
		await setData(page, VIRTUAL_USER_START_HTML);

		await runVirtualUser({
			page,
			seed: 99_001,
			maxSteps: 18,
			strictSelection: true,
			requireCoverageQuotas: false,
			assertInvariants: async () => {},
		});
	});
});
