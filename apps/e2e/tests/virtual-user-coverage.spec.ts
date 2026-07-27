// SPDX-License-Identifier: MIT
// Coverage quota enforcement — reachable vs unreachable actions.

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { attachPageDiagnostics } from './helpers/fuzz-harness.js';
import {
	assertCoverageQuotasMet,
	createCoverageCounter,
	createCoverageReachable,
	runVirtualUser,
	unmetCoverageQuotas,
	VIRTUAL_USER_START_HTML,
} from './helpers/virtual-user/index.js';

const DEMO = `${CLASSIC_DEMO}?p14Panels=1`;

test.describe('Virtual user coverage quotas', () => {
	test.setTimeout(120_000);
	test('assertCoverageQuotasMet ignores unreachable actions', () => {
		const counts = createCoverageCounter();
		counts.set('type', 2);
		const reachable = createCoverageReachable();
		reachable.add('type');
		// drag-select has quota 1 but was never reachable — should not fail.
		expect(() => assertCoverageQuotasMet(counts, reachable)).not.toThrow();
	});

	test('assertCoverageQuotasMet fails when reachable quota unmet', () => {
		const counts = createCoverageCounter();
		counts.set('type', 1);
		const reachable = createCoverageReachable();
		reachable.add('type');
		expect(() => assertCoverageQuotasMet(counts, reachable)).toThrow(/Coverage quotas unmet/);
		expect(unmetCoverageQuotas(counts, reachable)).toEqual([{ name: 'type', done: 1, quota: 2 }]);
	});

	test('50-step run satisfies requireCoverageQuotas on standard seed', async ({ page }) => {
		attachPageDiagnostics(page);
		await waitForClassicEditor(page, DEMO);
		await setData(page, VIRTUAL_USER_START_HTML);

		const result = await runVirtualUser({
			page,
			seed: 44_001,
			maxSteps: 50,
			requireCoverageQuotas: true,
			assertInvariants: async () => {},
		});

		expect(result.coverageSummary).toContain('type:');
		expect(unmetCoverageQuotas(result.coverage, result.coverageReachable)).toHaveLength(0);
	});

	test('short run fails requireCoverageQuotas when reachable actions stay under quota', async ({ page }) => {
		attachPageDiagnostics(page);
		await waitForClassicEditor(page, DEMO);
		await setData(page, VIRTUAL_USER_START_HTML);

		let coverageError: unknown;
		try {
			await runVirtualUser({
				page,
				seed: 44_002,
				maxSteps: 3,
				requireCoverageQuotas: true,
				assertInvariants: async () => {},
			});
		} catch (error) {
			coverageError = error;
		}

		expect(coverageError).toBeTruthy();
		expect(String(coverageError)).toMatch(/Coverage quotas unmet/);
	});
});
