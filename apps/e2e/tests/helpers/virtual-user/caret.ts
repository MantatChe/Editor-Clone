// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { EDITABLE_SELECTOR, flushEditorCommands } from '../classic-editor.js';
import type { CaretAnchor } from './observe.js';
import { randomInt } from './random.js';
import type { RandomFn } from './random.js';

const BLOCK_MARGIN_PX = 10;

function anchorToVerticalRatio(anchor: CaretAnchor, rng: RandomFn): number {
	switch (anchor) {
		case 'start':
			return 0.2 + rng() * 0.12;
		case 'middle':
			return 0.42 + rng() * 0.16;
		case 'end':
			return 0.72 + rng() * 0.18;
		default:
			return 0.15 + rng() * 0.7;
	}
}

/** Map anchor to horizontal position across the full block width (not capped at ~130px). */
function anchorToHorizontalRatio(anchor: CaretAnchor, rng: RandomFn): number {
	switch (anchor) {
		case 'start':
			return 0.04 + rng() * 0.14;
		case 'middle':
			return 0.38 + rng() * 0.24;
		case 'end':
			return 0.78 + rng() * 0.18;
		default:
			return 0.05 + rng() * 0.9;
	}
}

async function blockBoundingBox(page: Page, blockIndex: number) {
	const block = page.locator(EDITABLE_SELECTOR).locator(':scope > *').nth(blockIndex);
	await block.scrollIntoViewIfNeeded();
	const box = await block.boundingBox();
	if (!box) throw new Error(`Block ${blockIndex} has no layout box`);
	return box;
}

/** Click a root-level block in the editable using real mouse coordinates. */
export async function clickRootBlockCaret(
	page: Page,
	blockIndex: number,
	anchor: CaretAnchor,
	rng: RandomFn,
): Promise<void> {
	const box = await blockBoundingBox(page, blockIndex);
	const margin = Math.min(BLOCK_MARGIN_PX, Math.max(4, box.width * 0.03));
	const innerWidth = Math.max(12, box.width - margin * 2);
	const x = box.x + margin + anchorToHorizontalRatio(anchor, rng) * innerWidth;
	const y = box.y + box.height * anchorToVerticalRatio(anchor, rng);
	await page.mouse.click(x, y);
	await flushEditorCommands(page);
}

/** Drag within one root-level block (left → right). */
export async function dragSelectInRootBlock(page: Page, blockIndex: number, rng: RandomFn): Promise<void> {
	const box = await blockBoundingBox(page, blockIndex);
	if (box.width < 24) throw new Error(`Block ${blockIndex} is too small to drag-select`);

	const margin = Math.min(BLOCK_MARGIN_PX, Math.max(4, box.width * 0.03));
	const innerWidth = Math.max(12, box.width - margin * 2);
	const startX = box.x + margin + innerWidth * (0.08 + rng() * 0.12);
	const endX = box.x + margin + innerWidth * (0.72 + rng() * 0.18);
	const y = box.y + box.height * (0.35 + rng() * 0.3);
	await page.mouse.move(startX, y);
	await page.mouse.down();
	await page.mouse.move(endX, y, { steps: randomInt(rng, 4, 10) });
	await page.mouse.up();
	await flushEditorCommands(page);
}

/** Drag right → left within one block (reverse selection). */
export async function dragSelectInRootBlockReverse(page: Page, blockIndex: number, rng: RandomFn): Promise<void> {
	const box = await blockBoundingBox(page, blockIndex);
	if (box.width < 24) throw new Error(`Block ${blockIndex} is too small to drag-select`);

	const margin = Math.min(BLOCK_MARGIN_PX, Math.max(4, box.width * 0.03));
	const innerWidth = Math.max(12, box.width - margin * 2);
	const startX = box.x + margin + innerWidth * (0.75 + rng() * 0.15);
	const endX = box.x + margin + innerWidth * (0.05 + rng() * 0.15);
	const y = box.y + box.height * (0.35 + rng() * 0.3);
	await page.mouse.move(startX, y);
	await page.mouse.down();
	await page.mouse.move(endX, y, { steps: randomInt(rng, 4, 10) });
	await page.mouse.up();
	await flushEditorCommands(page);
}

/** Drag from one root block into another (cross-block range selection). */
export async function dragSelectAcrossRootBlocks(
	page: Page,
	startBlockIndex: number,
	endBlockIndex: number,
	rng: RandomFn,
): Promise<void> {
	const startBox = await blockBoundingBox(page, startBlockIndex);
	const endBox = await blockBoundingBox(page, endBlockIndex);

	const startMargin = Math.min(BLOCK_MARGIN_PX, Math.max(4, startBox.width * 0.03));
	const endMargin = Math.min(BLOCK_MARGIN_PX, Math.max(4, endBox.width * 0.03));
	const startInner = Math.max(12, startBox.width - startMargin * 2);
	const endInner = Math.max(12, endBox.width - endMargin * 2);

	const startX = startBox.x + startMargin + startInner * (0.12 + rng() * 0.25);
	const endX = endBox.x + endMargin + endInner * (0.55 + rng() * 0.3);
	const startY = startBox.y + startBox.height * (0.35 + rng() * 0.25);
	const endY = endBox.y + endBox.height * (0.35 + rng() * 0.25);

	await page.mouse.move(startX, startY);
	await page.mouse.down();
	await page.mouse.move(endX, endY, { steps: randomInt(rng, 6, 14) });
	await page.mouse.up();
	await flushEditorCommands(page);
}

export async function focusEditor(page: Page): Promise<void> {
	try {
		await page.locator(EDITABLE_SELECTOR).click({ position: { x: 12, y: 12 }, timeout: 4_000 });
	} catch {
		await page.evaluate(() => {
			const editor = (window as Window & { editor?: { ui?: { view?: { editableView?: { element?: HTMLElement } } } } })
				.editor;
			editor?.ui?.view?.editableView?.element?.focus();
		});
	}
	await flushEditorCommands(page);
}

export async function blurThenRefocusEditor(page: Page): Promise<void> {
	await page.keyboard.press('Escape').catch(() => undefined);
	await page.locator('h1').first().click({ force: true, timeout: 3_000 }).catch(() => undefined);
	await page.waitForTimeout(40);
	await focusEditor(page);
}

export const MOD_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';
