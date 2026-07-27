// SPDX-License-Identifier: MIT
// User-flow fuzz: real browser paths with semantic oracles (not "getData is string").

import { expect, test, type Page } from '@playwright/test';
import {
	CLASSIC_DEMO,
	flushEditorCommands,
	getData,
	getEditablePlainText,
	pasteHtml,
	selectBlockRange,
	setData,
	setSelectionInBlock,
	toolbarButton,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import {
	assertFuzzRoundHealth,
	assertHtmlSanity,
	assertNoFailures,
	attachPageDiagnostics,
	type FuzzFailure,
} from './helpers/fuzz-harness.js';
import { USER_FLOW_START_HTML } from './helpers/virtual-user/index.js';

const MOD_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';

const FLOW_SEQUENCES = Math.max(1, Math.floor(Number(process.env.USER_FLOW_SEQUENCES ?? 8)));
const FLOW_STEPS = Math.max(3, Math.floor(Number(process.env.USER_FLOW_STEPS ?? 12)));
const FLOW_SEED = Math.floor(Number(process.env.USER_FLOW_SEED ?? 42_001));

type FlowStep =
	| 'type-tail'
	| 'type-word'
	| 'enter-type'
	| 'select-bold'
	| 'paste-snippet'
	| 'undo-redo'
	| 'backspace-tail';

function seeded(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state * 1_664_525 + 1_013_904_223) >>> 0;
		return state / 0x1_0000_0000;
	};
}

function buildFlow(seed: number, length: number): FlowStep[] {
	const random = seeded(seed);
	const pool: FlowStep[] = [
		'type-tail',
		'type-word',
		'enter-type',
		'select-bold',
		'paste-snippet',
		'undo-redo',
		'backspace-tail',
	];
	return Array.from({ length }, () => pool[Math.floor(random() * pool.length)]!);
}

async function countRootBlocks(page: Page): Promise<number> {
	return page.evaluate(() => {
		const editor = (window as Window & { editor?: { model: { getRoot: (n: string) => { childCount: number } | null } } })
			.editor;
		return editor?.model?.getRoot('main')?.childCount ?? 0;
	});
}

async function pickTextBlockIndex(page: Page, rng: () => number): Promise<number> {
	const blockCount = await countRootBlocks(page);
	if (blockCount <= 0) return 0;
	return Math.floor(rng() * blockCount);
}

async function blockTextLength(page: Page, blockIndex: number): Promise<number> {
	return page.evaluate(index => {
		type Node = { is?: (t: string) => boolean; data?: string; getChildren?: () => Iterable<Node> };
		const editor = (window as Window & { editor?: { model: { getRoot: (n: string) => { getChild: (i: number) => Node | null } | null } } })
			.editor;
		const block = editor?.model?.getRoot('main')?.getChild(index);
		if (!block) return 0;
		let length = 0;
		const walk = (node: Node): void => {
			if (node.is?.('text') && typeof node.data === 'string') length += node.data.length;
			if (node.is?.('element')) for (const child of node.getChildren?.() ?? []) walk(child);
		};
		walk(block);
		return length;
	}, blockIndex);
}

async function clickToolbar(page: Page, label: string, failures: FuzzFailure[], step: number): Promise<void> {
	try {
		await toolbarButton(page, label).click();
		await flushEditorCommands(page);
	} catch (error) {
		failures.push({ step, op: 'toolbar-click', command: label, error: String(error) });
	}
}

async function applyFlowStep(
	page: Page,
	step: FlowStep,
	failures: FuzzFailure[],
	index: number,
	rng: () => number,
): Promise<void> {
	const blockIndex = await pickTextBlockIndex(page, rng);
	const beforeHtml = await getData(page);
	const beforePlain = await getEditablePlainText(page);

	switch (step) {
		case 'type-tail':
			await setSelectionInBlock(page, blockIndex, 'end');
			await page.keyboard.type('z');
			expect(await getEditablePlainText(page)).not.toBe(beforePlain);
			return;
		case 'type-word':
			await setSelectionInBlock(page, blockIndex, 'end');
			await page.keyboard.type(' flow');
			expect(await getEditablePlainText(page).then(t => t.length)).toBeGreaterThan(beforePlain.length);
			return;
		case 'enter-type':
			await setSelectionInBlock(page, blockIndex, 'end');
			await page.keyboard.press('Enter');
			await page.keyboard.type('Next');
			expect(await getData(page)).not.toBe(beforeHtml);
			return;
		case 'select-bold': {
			const textLen = await blockTextLength(page, blockIndex);
			if (textLen < 2) return;
			const end = Math.min(textLen, Math.max(2, Math.floor(textLen * 0.6)));
			await selectBlockRange(page, blockIndex, 0, end);
			const boldBefore = (beforeHtml.match(/<strong\b|<b\b/gi) ?? []).length;
			await clickToolbar(page, 'Bold', failures, index);
			const afterHtml = await getData(page);
			const boldAfter = (afterHtml.match(/<strong\b|<b\b/gi) ?? []).length;
			if (boldAfter <= boldBefore) {
				expect(afterHtml, 'Bold toolbar click should add strong/b markup').toMatch(/<(strong|b)\b/i);
			}
			return;
		}
		case 'paste-snippet':
			await setSelectionInBlock(page, blockIndex, 'end');
			await pasteHtml(page, '<p>pasted <em>em</em></p>');
			expect(await getEditablePlainText(page)).toContain('pasted');
			return;
		case 'undo-redo': {
			await setSelectionInBlock(page, blockIndex, 'end');
			const token = ` undo${index} `;
			await page.keyboard.type(token);
			await flushEditorCommands(page);
			const snapshotPlain = await getEditablePlainText(page);
			expect(snapshotPlain, 'typed undo probe should land').toContain(token.trim());
			await page.keyboard.press(`${MOD_KEY}+Z`);
			await flushEditorCommands(page);
			expect(await getEditablePlainText(page), 'Undo should remove typed probe').not.toContain(token.trim());
			await page.keyboard.press(`${MOD_KEY}+Shift+Z`);
			await flushEditorCommands(page);
			expect(await getEditablePlainText(page), 'Redo should restore typed probe').toContain(token.trim());
			return;
		}
		case 'backspace-tail':
			if (beforePlain.length === 0) return;
			await setSelectionInBlock(page, blockIndex, 'end');
			await page.keyboard.press('Backspace');
			expect(await getEditablePlainText(page).then(t => t.length)).toBeLessThanOrEqual(beforePlain.length);
			return;
	}
}

async function assertFlowOracle(page: Page): Promise<void> {
	const html = await getData(page);
	assertHtmlSanity(html);
	const plain = await getEditablePlainText(page);
	expect(plain.length).toBeGreaterThan(0);
	expect(html).not.toMatch(/undefined|NaN|\[object Object\]/);
}

test.describe('User-flow fuzz — browser paths with semantic oracles', () => {
	for (let sequence = 1; sequence <= FLOW_SEQUENCES; sequence++) {
		test(`flow-${sequence}: typed → format → paste → undo survives invariants`, async ({ page }) => {
			const { consoleErrors } = attachPageDiagnostics(page);
			const failures: FuzzFailure[] = [];
			const seed = FLOW_SEED + sequence * 997;
			const rng = seeded(seed);
			const flow = buildFlow(seed, FLOW_STEPS);

			await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1`);
			await setData(page, USER_FLOW_START_HTML);

			for (let i = 0; i < flow.length; i++) {
				await applyFlowStep(page, flow[i]!, failures, i, rng);
				await assertFlowOracle(page);
			}

			assertNoFailures(failures, `flow-${sequence}`);
			await assertFuzzRoundHealth(page, consoleErrors);
		});
	}
});
