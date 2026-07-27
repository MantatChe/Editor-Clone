// SPDX-License-Identifier: MIT
// Minimum action quotas — weighted random alone cannot guarantee feature coverage.

import { expect } from '@playwright/test';
import type { UserAction } from './types.js';
import { weightedRandom, type RandomFn } from './random.js';

/** Minimum executions per action name within one virtual-user run. */
export const ACTION_COVERAGE_QUOTAS: Readonly<Record<string, number>> = {
	type: 2,
	'shift-select': 1,
	'drag-select': 1,
	'drag-select-cross-block': 1,
	'drag-select-reverse': 1,
	'toolbar-bold': 1,
	'toolbar-italic': 1,
	'paste-plain': 1,
	'paste-html': 1,
	undo: 1,
	redo: 1,
	'toolbar-insert-table': 1,
	'click-table-cell': 1,
	'click-widget': 1,
	'ime-composition': 1,
	'open-link-dialog': 1,
};

export function createCoverageCounter(): Map<string, number> {
	return new Map();
}

export function createCoverageReachable(): Set<string> {
	return new Set();
}

export function recordCoverageReachable(reachable: Set<string>, pool: readonly UserAction[]): void {
	for (const action of pool) reachable.add(action.name);
}

export function recordCoverage(counts: Map<string, number>, actionName: string): void {
	counts.set(actionName, (counts.get(actionName) ?? 0) + 1);
}

export function coverageDeficit(counts: ReadonlyMap<string, number>, actionName: string): number {
	const quota = ACTION_COVERAGE_QUOTAS[actionName] ?? 0;
	if (quota <= 0) return 0;
	return Math.max(0, quota - (counts.get(actionName) ?? 0));
}

export function formatCoverageSummary(
	counts: ReadonlyMap<string, number>,
	reachable?: ReadonlySet<string>,
): string {
	const lines: string[] = [];
	for (const [name, quota] of Object.entries(ACTION_COVERAGE_QUOTAS)) {
		if (reachable && !reachable.has(name)) {
			lines.push(`${name}: n/a (never reachable)`);
			continue;
		}
		const done = counts.get(name) ?? 0;
		lines.push(`${name}: ${done}/${quota}${done >= quota ? ' ✓' : ''}`);
	}
	return lines.join('\n');
}

export function unmetCoverageQuotas(
	counts: ReadonlyMap<string, number>,
	reachable: ReadonlySet<string>,
): readonly { readonly name: string; readonly done: number; readonly quota: number }[] {
	const unmet: { name: string; done: number; quota: number }[] = [];
	for (const [name, quota] of Object.entries(ACTION_COVERAGE_QUOTAS)) {
		if (!reachable.has(name)) continue;
		const done = counts.get(name) ?? 0;
		if (done < quota) unmet.push({ name, done, quota });
	}
	return unmet;
}

/** Fail when a reachable action missed its quota (unreachable quotas are skipped). */
export function assertCoverageQuotasMet(
	counts: ReadonlyMap<string, number>,
	reachable: ReadonlySet<string>,
): void {
	const unmet = unmetCoverageQuotas(counts, reachable);
	if (unmet.length === 0) return;

	const detail = unmet.map(entry => `${entry.name}: ${entry.done}/${entry.quota}`).join(', ');
	expect(unmet, `Coverage quotas unmet for reachable actions: ${detail}`).toHaveLength(0);
}

export function unmetCoverageActions(pool: readonly UserAction[], counts: ReadonlyMap<string, number>): UserAction[] {
	return pool.filter(action => coverageDeficit(counts, action.name) > 0);
}

/** Prefer actions with remaining quota; fall back to weighted random. */
export function pickActionWithCoverage(
	pool: readonly UserAction[],
	counts: ReadonlyMap<string, number>,
	rng: RandomFn,
): UserAction {
	const unmet = unmetCoverageActions(pool, counts);
	if (unmet.length === 0) return weightedRandom(pool, rng);

	const needsInlineFormat =
		coverageDeficit(counts, 'toolbar-bold') > 0 || coverageDeficit(counts, 'toolbar-italic') > 0;
	const formatUnmet = unmet.filter(action => action.name === 'toolbar-bold' || action.name === 'toolbar-italic');
	if (needsInlineFormat && formatUnmet.length > 0) {
		return weightedRandom(formatUnmet, rng);
	}

	const canFormatNow = pool.some(action => action.name === 'toolbar-bold' || action.name === 'toolbar-italic');
	const selectionHelpers = pool.filter(
		action => action.name === 'shift-select' || action.name.startsWith('drag-select'),
	);
	const otherUnmet = unmet.filter(
		action =>
			action.name !== 'toolbar-bold' &&
			action.name !== 'toolbar-italic' &&
			action.name !== 'shift-select' &&
			!action.name.startsWith('drag-select'),
	);
	if (needsInlineFormat && !canFormatNow && selectionHelpers.length > 0 && otherUnmet.length === 0) {
		return weightedRandom(selectionHelpers, rng);
	}

	let bestDeficit = 0;
	for (const action of unmet) {
		bestDeficit = Math.max(bestDeficit, coverageDeficit(counts, action.name));
	}

	const urgent = unmet.filter(action => coverageDeficit(counts, action.name) === bestDeficit);
	const minDone = Math.min(...urgent.map(action => counts.get(action.name) ?? 0));
	const starved = urgent.filter(action => (counts.get(action.name) ?? 0) === minDone);
	return weightedRandom(starved, rng);
}
