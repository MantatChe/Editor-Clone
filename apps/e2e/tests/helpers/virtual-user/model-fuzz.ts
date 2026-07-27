// SPDX-License-Identifier: MIT
// fast-check asyncModelRun — browser-backed command sequences with shrink + shared oracles.

import fc, { type AsyncCommand } from 'fast-check';
import type { Page } from '@playwright/test';
import { DEFAULT_USER_ACTIONS } from './actions.js';
import { focusEditor } from './caret.js';
import { executeUserAction } from './execute-action.js';
import { observe } from './observe.js';
import { seeded, type RandomFn } from './random.js';
import type { UserAction, UserState } from './types.js';
import { actionAllowedByStacks, createUndoRedoStacks, type UndoRedoStacks } from './undo-stack.js';

export interface ModelFuzzReal {
	readonly page: Page;
	readonly rng: RandomFn;
	readonly stacks: UndoRedoStacks;
	readonly strictSelection: boolean;
	readonly actionTimeoutMs: number;
	readonly assertOutcomes: boolean;
}

function buildCommandFromAction(action: UserAction, stacks: UndoRedoStacks): AsyncCommand<UserState, ModelFuzzReal> {
	return {
		check: state => actionAllowedByStacks(action.name, stacks) && action.canRun(state),
		run: async (state, real) => {
			await executeUserAction({
				page: real.page,
				action,
				state,
				rng: real.rng,
				stacks: real.stacks,
				assertOutcomes: real.assertOutcomes,
				strictSelection: real.strictSelection,
				actionTimeoutMs: real.actionTimeoutMs,
			});
			Object.assign(state, await observe(real.page));
		},
		toString: () => action.name,
	};
}

export function buildVirtualUserCommandArbitrary(stacks: UndoRedoStacks): fc.Arbitrary<AsyncCommand<UserState, ModelFuzzReal>> {
	return fc.constantFrom(...DEFAULT_USER_ACTIONS.map(action => buildCommandFromAction(action, stacks)));
}

export interface ModelFuzzOptions {
	readonly page: Page;
	readonly seed: number;
	readonly maxCommands?: number;
	readonly assertInvariants: (page: Page) => Promise<void>;
	readonly assertActionOutcomes?: boolean;
	readonly strictSelection?: boolean;
	readonly actionTimeoutMs?: number;
}

/** Run one asyncModelRun sequence; fast-check shrinks on failure (endOnFailure). */
export async function runModelFuzz(options: ModelFuzzOptions): Promise<void> {
	const maxCommands = options.maxCommands ?? 18;
	const stacks = createUndoRedoStacks();
	const commandArb = buildVirtualUserCommandArbitrary(stacks);

	await fc.assert(
		fc.asyncProperty(fc.commands([commandArb], { maxCommands, size: 'medium' }), async cmds => {
			const setup = async (): Promise<{ model: UserState; real: ModelFuzzReal }> => {
				await focusEditor(options.page);
				return {
					model: await observe(options.page),
					real: {
						page: options.page,
						rng: seeded(options.seed),
						stacks,
						strictSelection: options.strictSelection === true,
						actionTimeoutMs: options.actionTimeoutMs ?? 20_000,
						assertOutcomes: options.assertActionOutcomes !== false,
					},
				};
			};

			await fc.asyncModelRun(setup, cmds);
			await options.assertInvariants(options.page);
		}),
		{
			seed: options.seed,
			endOnFailure: true,
			numRuns: 1,
		},
	);
}
