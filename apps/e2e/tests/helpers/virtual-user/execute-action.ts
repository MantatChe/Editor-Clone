// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { flushEditorCommands } from '../classic-editor.js';
import { assertActionOutcome, captureActionSnapshot, type ActionMeta, type ActionSnapshot } from './action-oracles.js';
import type { ActionContext, UserAction, UserState } from './types.js';
import type { RandomFn } from './random.js';
import {
	alignRedoStackToDocument,
	alignUndoStackToDocument,
	documentChanged,
	pushRedoCheckpoint,
	pushUndoCheckpoint,
	type UndoRedoStacks,
} from './undo-stack.js';

export interface ExecuteUserActionOptions {
	readonly page: Page;
	readonly action: UserAction;
	readonly state: UserState;
	readonly rng: RandomFn;
	readonly stacks: UndoRedoStacks;
	readonly assertOutcomes?: boolean;
	readonly strictSelection?: boolean;
	readonly actionTimeoutMs?: number;
}

function undoHadEffect(before: ActionSnapshot, after: ActionSnapshot): boolean {
	return (
		after.data !== before.data ||
		after.plainText !== before.plainText ||
		after.selection !== before.selection ||
		after.selectionOffset !== before.selectionOffset ||
		after.selectionBlockIndex !== before.selectionBlockIndex
	);
}

/** Run one virtual-user action with optional before/after oracles and undo-stack bookkeeping. */
export async function executeUserAction(options: ExecuteUserActionOptions): Promise<void> {
	const assertOutcomes = options.assertOutcomes !== false;
	const strictSelection = options.strictSelection === true;
	const actionTimeoutMs = options.actionTimeoutMs ?? 20_000;
	const context: ActionContext = { meta: {} };

	const before = assertOutcomes ? await captureActionSnapshot(options.page) : null;

	await Promise.race([
		options.action.run(options.page, options.state, options.rng, context),
		new Promise<never>((_, reject) => {
			setTimeout(
				() => reject(new Error(`Action "${options.action.name}" timed out after ${actionTimeoutMs}ms`)),
				actionTimeoutMs,
			);
		}),
	]);
	await flushEditorCommands(options.page);

	if (!assertOutcomes || !before) return;

	const after = await captureActionSnapshot(options.page);
	const meta: ActionMeta = {
		typedText: context.meta.typedText as string | undefined,
		pastedPlain: context.meta.pastedPlain as string | undefined,
		pastedHtmlSnippet: context.meta.pastedHtmlSnippet as string | undefined,
		revertTarget:
			options.action.name === 'undo' ? alignUndoStackToDocument(options.stacks, after) : undefined,
		redoTarget:
			options.action.name === 'redo' ? alignRedoStackToDocument(options.stacks, after) : undefined,
	};
	assertActionOutcome(options.action.name, before, after, meta, { strictSelection });

	if (options.action.name === 'undo' && undoHadEffect(before, after) && meta.revertTarget) {
		pushRedoCheckpoint(options.stacks, before);
	} else if (options.action.name === 'redo' && undoHadEffect(before, after) && meta.redoTarget) {
		pushUndoCheckpoint(options.stacks, before);
	} else if (
		options.action.name !== 'undo' &&
		options.action.name !== 'redo' &&
		documentChanged(before, after)
	) {
		pushUndoCheckpoint(options.stacks, before);
	}
}
