// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { ensureCompositionEnded, flushEditorCommands, pasteHtml, pastePlainText, setSelectionInBlock, toolbarButton } from '../classic-editor.js';
import { clickRootBlockCaret, focusEditor } from './caret.js';
import { observe } from './observe.js';
import { pickOne, randomInt, randomPasteHtml, randomPastePlain, randomText, seeded, type RandomFn } from './random.js';
import type { SemanticOperation, SemanticTrace } from './semantic-trace.js';
import { simulateIMEComposition } from './ime.js';

export interface ReplayOptions {
	readonly seed: number;
	readonly remapBlocks?: boolean;
	readonly injectUndoEvery?: number;
	readonly delayMs?: readonly [number, number];
}

export interface ReplayResult {
	readonly stepsRun: number;
	readonly skipped: number;
	readonly trace: readonly SemanticOperation[];
}

function delay(rng: RandomFn, range: readonly [number, number]): Promise<void> {
	const ms = randomInt(rng, range[0], range[1]);
	return new Promise(resolve => setTimeout(resolve, ms));
}

function resolveBlockIndex(
	op: SemanticOperation,
	stateBlocks: readonly { index: number; type: string }[],
	rng: RandomFn,
	remap: boolean,
): number | null {
	if (op.blockIndex >= 0 && !remap) return op.blockIndex;
	const sameType = stateBlocks.filter(block => block.type === op.blockType);
	if (sameType.length > 0) return pickOne(rng, sameType).index;
	if (stateBlocks.length === 0) return null;
	return pickOne(rng, stateBlocks).index;
}

async function replayOperation(
	page: Page,
	op: SemanticOperation,
	rng: RandomFn,
	remapBlocks: boolean,
): Promise<'run' | 'skip'> {
	const state = await observe(page);

	if (op.focus === 'editor' && state.focus !== 'editor') {
		await focusEditor(page);
	}

	const blockIndex = resolveBlockIndex(op, state.blocks, rng, remapBlocks);
	if (blockIndex !== null && op.kind !== 'focus') {
		if (op.blockType === 'paragraph') {
			await setSelectionInBlock(page, blockIndex, 'end');
		} else {
			await clickRootBlockCaret(page, blockIndex, 'random', rng);
		}
		await flushEditorCommands(page);
	}

	switch (op.kind) {
		case 'beforeinput':
			return replayBeforeInput(page, op, rng);
		case 'keydown':
			return replayKeydown(page, op);
		case 'paste':
			await pasteHtml(page, randomPasteHtml(rng));
			await flushEditorCommands(page);
			return 'run';
		case 'composition':
			await simulateIMEComposition(page, rng);
			await ensureCompositionEnded(page);
			return 'run';
		case 'focus':
			if (state.focus !== 'editor') await focusEditor(page);
			return 'run';
		default:
			return 'skip';
	}
}

async function replayBeforeInput(page: Page, op: SemanticOperation, rng: RandomFn): Promise<'run' | 'skip'> {
	switch (op.inputType) {
		case 'insertText':
			await page.keyboard.type(randomText(rng, 2), { delay: randomInt(rng, 0, 60) });
			break;
		case 'insertParagraph':
			await page.keyboard.press('Enter');
			break;
		case 'insertLineBreak':
			await page.keyboard.press('Shift+Enter');
			break;
		case 'deleteContentBackward':
			await page.keyboard.press('Backspace');
			break;
		case 'deleteContentForward':
			await page.keyboard.press('Delete');
			break;
		case 'insertFromPaste':
			await pastePlainText(page, randomPastePlain(rng));
			break;
		case 'insertCompositionText':
			await simulateIMEComposition(page, rng);
			await ensureCompositionEnded(page);
			break;
		default:
			return 'skip';
	}
	await flushEditorCommands(page);
	return 'run';
}

async function replayKeydown(page: Page, op: SemanticOperation): Promise<'run' | 'skip'> {
	if (!op.key) return 'skip';
	if (op.key === 'Enter') {
		await page.keyboard.press('Enter');
	} else if (op.key.startsWith('Arrow')) {
		await page.keyboard.press(op.key);
	} else if (op.key === 'Backspace' || op.key === 'Delete') {
		await page.keyboard.press(op.key);
	} else if (op.key === 'z' && op.focus === 'editor') {
		await toolbarButton(page, 'Undo').click();
	} else {
		return 'skip';
	}
	await flushEditorCommands(page);
	return 'run';
}

/** Replay a semantic trace with randomized text/block mapping. */
export async function replaySemanticTrace(page: Page, trace: SemanticTrace, options: ReplayOptions): Promise<ReplayResult> {
	const rng = seeded(options.seed);
	const delayRange = options.delayMs ?? [0, 40];
	let stepsRun = 0;
	let skipped = 0;

	for (let i = 0; i < trace.operations.length; i++) {
		if (options.injectUndoEvery && i > 0 && i % options.injectUndoEvery === 0) {
			const state = await observe(page);
			if (state.canUndo) {
				await toolbarButton(page, 'Undo').click();
				await flushEditorCommands(page);
			}
		}

		await delay(rng, delayRange);
		const outcome = await replayOperation(page, trace.operations[i]!, rng, options.remapBlocks ?? true);
		if (outcome === 'run') stepsRun++;
		else skipped++;
	}

	return { stepsRun, skipped, trace: trace.operations };
}

/** Convert virtual-user action trace entries into semantic-ish replay corpus (no body). */
export function actionTraceToSemanticOperations(
	entries: readonly { step: number; name: string; stateBefore: { selection: string; focus: string; blocks: readonly { index: number; type: string }[] } }[],
): SemanticOperation[] {
	return entries.map(entry => {
		const block = entry.stateBefore.blocks[0];
		return {
			seq: entry.step,
			kind: mapActionToKind(entry.name),
			inputType: mapActionToInputType(entry.name),
			key: mapActionToKey(entry.name),
			blockType: block?.type ?? 'paragraph',
			blockIndex: block?.index ?? 0,
			selection: entry.stateBefore.selection as SemanticOperation['selection'],
			focus: entry.stateBefore.focus as SemanticOperation['focus'],
			focusChangedRecently: entry.name === 'blur-refocus' || entry.name === 'focus-editor',
		};
	});
}

function mapActionToKind(name: string): SemanticOperation['kind'] {
	if (name === 'paste-html' || name === 'paste-plain') return 'paste';
	if (name === 'ime-composition') return 'composition';
	if (name.startsWith('toolbar-')) return 'keydown';
	return 'beforeinput';
}

function mapActionToInputType(name: string): string | undefined {
	switch (name) {
		case 'type':
			return 'insertText';
		case 'enter':
			return 'insertParagraph';
		case 'backspace':
			return 'deleteContentBackward';
		case 'delete':
			return 'deleteContentForward';
		case 'paste-plain':
			return 'insertFromPaste';
		case 'ime-composition':
			return 'insertCompositionText';
		default:
			return undefined;
	}
}

function mapActionToKey(name: string): string | undefined {
	switch (name) {
		case 'enter':
			return 'Enter';
		case 'backspace':
			return 'Backspace';
		case 'delete':
			return 'Delete';
		case 'undo':
			return 'z';
		default:
			return undefined;
	}
}
