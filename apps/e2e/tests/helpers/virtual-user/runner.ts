// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { DEFAULT_USER_ACTIONS } from './actions.js';
import { focusEditor } from './caret.js';
import {
	assertCoverageQuotasMet,
	createCoverageCounter,
	createCoverageReachable,
	formatCoverageSummary,
	pickActionWithCoverage,
	recordCoverage,
	recordCoverageReachable,
} from './coverage.js';
import { executeUserAction } from './execute-action.js';
import { observe } from './observe.js';
import { seeded, weightedRandom } from './random.js';
import type { ActionTraceEntry, UserAction } from './types.js';
import { VirtualUserFailureError as FailureError } from './types.js';
import { ensureCompositionEnded } from '../classic-editor.js';
import { readSemanticTrace } from './semantic-trace.js';
import { createUndoRedoStacks, actionAllowedByStacks, type UndoRedoStacks } from './undo-stack.js';

export interface VirtualUserRunOptions {
	readonly page: Page;
	readonly seed: number;
	readonly maxSteps: number;
	readonly actions?: readonly UserAction[];
	readonly assertInvariants: (page: Page) => Promise<void>;
	readonly recordSemantic?: boolean;
	readonly enforceCoverage?: boolean;
	readonly assertActionOutcomes?: boolean;
	/** Fail at end if reachable action quotas were not met. Defaults to enforceCoverage value. */
	readonly requireCoverageQuotas?: boolean;
	readonly strictSelection?: boolean;
	readonly actionTimeoutMs?: number;
}

export interface VirtualUserRunResult {
	readonly seed: number;
	readonly stepsCompleted: number;
	readonly trace: readonly ActionTraceEntry[];
	readonly coverage: ReadonlyMap<string, number>;
	readonly coverageReachable: ReadonlySet<string>;
	readonly coverageSummary: string;
	readonly semanticTrace?: readonly import('./semantic-trace.js').SemanticOperation[];
}

function filterPoolForUndoRedo(pool: readonly UserAction[], stacks: UndoRedoStacks): UserAction[] {
	return pool.filter(action => actionAllowedByStacks(action.name, stacks));
}

export async function runVirtualUser(options: VirtualUserRunOptions): Promise<VirtualUserRunResult> {
	const random = seeded(options.seed);
	const actions = options.actions ?? DEFAULT_USER_ACTIONS;
	const trace: ActionTraceEntry[] = [];
	const coverage = createCoverageCounter();
	const coverageReachable = createCoverageReachable();
	const stacks = createUndoRedoStacks();
	const enforceCoverage = options.enforceCoverage !== false;
	const requireQuotas = options.requireCoverageQuotas === true;
	const assertOutcomes = options.assertActionOutcomes !== false;
	const strictSelection = options.strictSelection === true;
	const actionTimeoutMs = options.actionTimeoutMs ?? 20_000;

	for (let step = 1; step <= options.maxSteps; step++) {
		let state = await observe(options.page);
		let pool = actions.filter(action => action.canRun(state));
		pool = filterPoolForUndoRedo(pool, stacks);
		recordCoverageReachable(coverageReachable, pool);

		if (pool.length === 0) {
			await focusEditor(options.page);
			state = await observe(options.page);
			pool = filterPoolForUndoRedo(
				actions.filter(action => action.canRun(state)),
				stacks,
			);
			recordCoverageReachable(coverageReachable, pool);
		}
		if (pool.length === 0) {
			throw new FailureError(options.seed, trace, step, new Error('No user actions available for observed state'));
		}

		const action = enforceCoverage ? pickActionWithCoverage(pool, coverage, random) : weightedRandom(pool, random);
		const description = action.describe(state);
		trace.push({ step, name: action.name, description, stateBefore: state });

		try {
			await executeUserAction({
				page: options.page,
				action,
				state,
				rng: random,
				stacks,
				assertOutcomes,
				strictSelection,
				actionTimeoutMs,
			});
			await options.assertInvariants(options.page);
			recordCoverage(coverage, action.name);
		} catch (error) {
			if (error instanceof FailureError) throw error;
			throw new FailureError(options.seed, trace, step, error);
		}
	}

	if (requireQuotas) {
		assertCoverageQuotasMet(coverage, coverageReachable);
	}

	await ensureCompositionEnded(options.page);

	const semanticTrace = options.recordSemantic ? await readSemanticTrace(options.page) : undefined;

	return {
		seed: options.seed,
		stepsCompleted: options.maxSteps,
		trace,
		coverage,
		coverageReachable,
		coverageSummary: formatCoverageSummary(coverage, coverageReachable),
		semanticTrace,
	};
}

export function formatTraceForFailure(result: VirtualUserRunResult | { trace: readonly ActionTraceEntry[]; seed: number }): string {
	return result.trace.map(entry => `#${entry.step} ${entry.name}: ${entry.description}`).join('\n');
}

export type { VirtualUserFailureError } from './types.js';
