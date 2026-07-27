// SPDX-License-Identifier: MIT

import { expect, type Page } from '@playwright/test';
import { flushEditorCommands, pasteHtml, pastePlainText, setSelectionInBlock, toolbarButton } from '../classic-editor.js';
import {
	blurThenRefocusEditor,
	clickRootBlockCaret,
	dragSelectAcrossRootBlocks,
	dragSelectInRootBlock,
	dragSelectInRootBlockReverse,
	focusEditor,
	MOD_KEY,
} from './caret.js';
import { simulateIMEComposition, simulateIMECompositionCancel } from './ime.js';
import { observe, pickCaretAnchor, pickParagraphBlock, pickRandomBlock, pickTextBlock } from './observe.js';
import {
	randomInt,
	randomPasteHtml,
	randomPastePlain,
	randomText,
	type RandomFn,
} from './random.js';
import type { ActionContext, UserAction, UserState } from './types.js';

async function placeCaretInRandomBlock(page: Page, state: UserState, rng: RandomFn): Promise<UserState> {
	if (state.focus !== 'editor') {
		await focusEditor(page);
		state = await observe(page);
	}
	const block = pickParagraphBlock(state, rng) ?? pickTextBlock(state, rng) ?? pickRandomBlock(state, rng);
	if (!block) {
		await focusEditor(page);
		return observe(page);
	}
	if (block.type === 'paragraph') {
		await setSelectionInBlock(page, block.index, block.textLength > 0 ? 'end' : 0);
	} else {
		await clickRootBlockCaret(page, block.index, pickCaretAnchor(rng), rng);
	}
	await flushEditorCommands(page);
	return observe(page);
}

export const DEFAULT_USER_ACTIONS: readonly UserAction[] = [
	{
		name: 'focus-editor',
		weight: 4,
		canRun: state => state.focus !== 'editor' && !state.dialogOpen,
		describe: state => `focus editor from ${state.focus}`,
		run: async page => {
			await focusEditor(page);
		},
	},
	{
		name: 'click-caret',
		weight: 14,
		canRun: state => !state.dialogOpen && state.blocks.some(block => block.textLength > 0),
		describe: state => {
			const block = pickTextBlock(state, () => 0.5) ?? state.blocks[0];
			return `click caret in block ${block?.type ?? 'none'}#${block?.index ?? 0} (full width)`;
		},
		run: async (page, state, rng) => {
			await placeCaretInRandomBlock(page, state, rng);
		},
	},
	{
		name: 'type',
		weight: 22,
		canRun: state =>
			state.focus === 'editor' &&
			state.selection !== 'tableCells' &&
			!state.dialogOpen &&
			state.blocks.some(block => block.type === 'paragraph'),
		describe: state => `type text (${state.selection} selection)`,
		run: async (page, state, rng, context) => {
			const fresh = state.focus === 'editor' ? state : await placeCaretInRandomBlock(page, state, rng);
			if (fresh.focus !== 'editor') await focusEditor(page);
			const text = randomText(rng);
			context?.meta && (context.meta.typedText = text);
			await page.keyboard.type(text, { delay: randomInt(rng, 0, 80) });
			await flushEditorCommands(page);
		},
	},
	{
		name: 'enter',
		weight: 6,
		canRun: state =>
			state.focus === 'editor' &&
			state.selection === 'caret' &&
			!state.dialogOpen &&
			state.blocks.some(block => block.type === 'paragraph'),
		describe: () => 'press Enter',
		run: async page => {
			const inserted = await page.evaluate(() => {
				const editor = (window as Window & {
					editor?: {
						commands: { get: (n: string) => { isEnabled?: boolean } | undefined };
						execute: (n: string) => unknown;
						editing: { forceRender: () => void };
					};
				}).editor;
				if (!editor) return false;
				const cmd = editor.commands.get('insertParagraph');
				if (cmd?.isEnabled === false) return false;
				try {
					editor.execute('insertParagraph');
					editor.editing.forceRender();
					return true;
				} catch {
					return false;
				}
			});
			if (!inserted) {
				await page.keyboard.press('Enter');
			}
			await flushEditorCommands(page);
		},
	},
	{
		name: 'backspace',
		weight: 8,
		canRun: state =>
			state.focus === 'editor' &&
			state.selection !== 'tableCells' &&
			!state.dialogOpen &&
			state.blocks.some(block => block.type === 'paragraph'),
		describe: state => `Backspace (${state.selection})`,
		run: async page => {
			await page.keyboard.press('Backspace');
			await flushEditorCommands(page);
		},
	},
	{
		name: 'delete',
		weight: 5,
		canRun: state => state.focus === 'editor' && state.selection !== 'none' && !state.dialogOpen,
		describe: state => `Delete (${state.selection})`,
		run: async page => {
			await page.keyboard.press('Delete');
			await flushEditorCommands(page);
		},
	},
	{
		name: 'arrow-move',
		weight: 8,
		canRun: state => state.focus === 'editor' && !state.dialogOpen,
		describe: () => 'move caret with arrow keys',
		run: async (page, _state, rng) => {
			const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;
			const presses = randomInt(rng, 1, 4);
			for (let i = 0; i < presses; i++) {
				await page.keyboard.press(keys[randomInt(rng, 0, keys.length - 1)]!);
			}
			await flushEditorCommands(page);
		},
	},
	{
		name: 'shift-select',
		weight: 7,
		canRun: state => state.focus === 'editor' && !state.dialogOpen,
		describe: () => 'extend selection with Shift+Arrow (incl. backward)',
		run: async (page, state, rng) => {
			if (state.focus !== 'editor') await focusEditor(page);
			const backward = rng() < 0.35;
			const horizontal = rng() < 0.8;
			const key = horizontal
				? backward
					? 'Shift+ArrowLeft'
					: 'Shift+ArrowRight'
				: backward
					? 'Shift+ArrowUp'
					: 'Shift+ArrowDown';
			const repeats = randomInt(rng, 2, 6);
			for (let i = 0; i < repeats; i++) {
				await page.keyboard.press(key);
			}
			await flushEditorCommands(page);
		},
	},
	{
		name: 'drag-select',
		weight: 6,
		canRun: state => state.focus === 'editor' && state.blocks.some(block => block.textLength > 2) && !state.dialogOpen,
		describe: state => `drag-select forward in one of ${state.blocks.length} blocks`,
		run: async (page, state, rng) => {
			const candidates = state.blocks.filter(block => block.textLength > 2);
			const block = candidates[Math.floor(rng() * candidates.length)] ?? pickTextBlock(state, rng);
			if (!block) return;
			if (state.focus !== 'editor') await focusEditor(page);
			await dragSelectInRootBlock(page, block.index, rng);
		},
	},
	{
		name: 'drag-select-reverse',
		weight: 4,
		canRun: state => state.focus === 'editor' && state.blocks.some(block => block.textLength > 2) && !state.dialogOpen,
		describe: () => 'drag-select backward (right → left)',
		run: async (page, state, rng) => {
			const candidates = state.blocks.filter(block => block.textLength > 2);
			const block = candidates[Math.floor(rng() * candidates.length)] ?? pickTextBlock(state, rng);
			if (!block) return;
			if (state.focus !== 'editor') await focusEditor(page);
			await dragSelectInRootBlockReverse(page, block.index, rng);
		},
	},
	{
		name: 'drag-select-cross-block',
		weight: 5,
		canRun: state =>
			state.focus === 'editor' &&
			state.blocks.filter(block => block.textLength > 0).length >= 2 &&
			!state.dialogOpen,
		describe: state => `drag-select across blocks (${state.blocks.length} root blocks)`,
		run: async (page, state, rng) => {
			const candidates = state.blocks.filter(block => block.textLength > 0);
			if (candidates.length < 2) return;
			const start = candidates[Math.floor(rng() * candidates.length)]!;
			let end = candidates[Math.floor(rng() * candidates.length)]!;
			if (end.index === start.index && candidates.length > 1) {
				end = candidates.find(block => block.index !== start.index) ?? end;
			}
			if (state.focus !== 'editor') await focusEditor(page);
			await dragSelectAcrossRootBlocks(page, start.index, end.index, rng);
		},
	},
	{
		name: 'toolbar-bold',
		weight: 4,
		canRun: state =>
			state.focus === 'editor' &&
			state.canFormatInline &&
			(state.selection === 'range' || state.selection === 'crossBlock') &&
			!state.dialogOpen,
		describe: () => 'click Bold in main toolbar',
		run: async page => {
			await toolbarButton(page, 'Bold').click({ timeout: 5_000 });
			await flushEditorCommands(page);
		},
	},
	{
		name: 'toolbar-italic',
		weight: 3,
		canRun: state =>
			state.focus === 'editor' &&
			state.canFormatInline &&
			(state.selection === 'range' || state.selection === 'crossBlock') &&
			!state.dialogOpen,
		describe: () => 'click Italic in main toolbar',
		run: async page => {
			await toolbarButton(page, 'Italic').click({ timeout: 5_000 });
			await flushEditorCommands(page);
		},
	},
	{
		name: 'open-link-dialog',
		weight: 3,
		canRun: state =>
			state.focus === 'editor' &&
			state.canOpenLink &&
			(state.selection === 'range' || state.selection === 'crossBlock') &&
			!state.dialogOpen,
		describe: () => 'open Link dialog from toolbar then dismiss',
		run: async page => {
			await toolbarButton(page, 'Link').click({ timeout: 5_000 });
			const panel = page.locator('.ck-link-dialog__panel:not([hidden])');
			const opened = await panel.isVisible().catch(() => false);
			if (opened) {
				await page.keyboard.press('Escape');
			}
			await flushEditorCommands(page);
		},
	},
	{
		name: 'toolbar-insert-table',
		weight: 3,
		canRun: state => state.focus === 'editor' && !state.dialogOpen && !state.hasTable,
		describe: () => 'insert 2×2 table via toolbar',
		run: async (page, state, rng) => {
			await placeCaretInRandomBlock(page, state, rng);
			await toolbarButton(page, 'Insert 2×2 table').click();
			await flushEditorCommands(page);
		},
	},
	{
		name: 'click-table-cell',
		weight: 4,
		canRun: state => state.hasTable && !state.dialogOpen,
		describe: () => 'click a table cell',
		run: async (page, _state, rng) => {
			const cells = page.locator('[data-editor-clone-editable="true"] table td, [data-editor-clone-editable="true"] table th');
			const count = await cells.count();
			if (count === 0) return;
			const index = randomInt(rng, 0, count - 1);
			await cells.nth(index).click({ timeout: 5_000 });
			await flushEditorCommands(page);
		},
	},
	{
		name: 'click-widget',
		weight: 4,
		canRun: state => state.hasWidget && !state.dialogOpen,
		describe: state => `click widget block (${state.blocks.map(b => b.type).join(', ')})`,
		run: async (page, _state, rng) => {
			const widgets = page.locator('[data-editor-clone-editable="true"] [data-editor-clone-widget="true"]');
			const count = await widgets.count();
			if (count === 0) return;
			const index = randomInt(rng, 0, count - 1);
			const widget = widgets.nth(index);
			await widget.scrollIntoViewIfNeeded();
			await widget.click({ timeout: 5_000 });
			await flushEditorCommands(page);
		},
	},
	{
		name: 'paste-html',
		weight: 4,
		canRun: state =>
			state.focus === 'editor' &&
			state.selection !== 'tableCells' &&
			!state.dialogOpen &&
			state.blocks.some(block => block.type === 'paragraph'),
		describe: () => 'paste small HTML snippet',
		run: async (page, state, rng, context) => {
			await placeCaretInRandomBlock(page, state, rng);
			const html = randomPasteHtml(rng);
			const wordMatch = html.match(/<strong>([^<]+)<\/strong>/i);
			if (context?.meta) {
				context.meta.pastedHtmlSnippet = wordMatch?.[1] ?? 'pasted';
			}
			await pasteHtml(page, html);
		},
	},
	{
		name: 'paste-plain',
		weight: 4,
		canRun: state =>
			state.focus === 'editor' &&
			state.selection !== 'tableCells' &&
			!state.dialogOpen &&
			state.blocks.some(block => block.type === 'paragraph'),
		describe: () => 'paste plain text',
		run: async (page, state, rng, context) => {
			await placeCaretInRandomBlock(page, state, rng);
			const plain = randomPastePlain(rng);
			context?.meta && (context.meta.pastedPlain = plain);
			await pastePlainText(page, plain);
		},
	},
	{
		name: 'undo',
		weight: 4,
		canRun: state => state.canUndo && !state.dialogOpen,
		describe: () => 'undo (Control/Cmd+Z)',
		run: async (page, state) => {
			if (state.focus !== 'editor') await focusEditor(page);
			await page.keyboard.press(`${MOD_KEY}+z`);
			await flushEditorCommands(page);
		},
	},
	{
		name: 'redo',
		weight: 2,
		canRun: state => state.canRedo && !state.dialogOpen,
		describe: () => 'redo (Control/Cmd+Shift+Z)',
		run: async (page, state) => {
			if (state.focus !== 'editor') await focusEditor(page);
			await page.keyboard.press(`${MOD_KEY}+Shift+z`);
			await flushEditorCommands(page);
		},
	},
	{
		name: 'blur-refocus',
		weight: 2,
		canRun: state => !state.dialogOpen,
		describe: state => `blur then refocus from ${state.focus}`,
		run: async page => {
			await blurThenRefocusEditor(page);
		},
	},
	{
		name: 'escape-dialog',
		weight: 8,
		canRun: state => state.dialogOpen,
		describe: () => 'Escape open dialog',
		run: async page => {
			await page.keyboard.press('Escape');
			await flushEditorCommands(page);
		},
	},
	{
		name: 'ime-composition',
		weight: 5,
		canRun: state => state.focus === 'editor' && state.selection === 'caret' && !state.dialogOpen,
		describe: () => 'IME composition commit (CJK)',
		run: async (page, state, rng, context) => {
			if (state.focus !== 'editor') await focusEditor(page);
			const payload = await simulateIMEComposition(page, rng);
			context?.meta && (context.meta.typedText = payload.commit);
		},
	},
	{
		name: 'ime-composition-cancel',
		weight: 2,
		canRun: state => state.focus === 'editor' && state.selection === 'caret' && !state.dialogOpen,
		describe: () => 'IME composition then Escape cancel',
		run: async (page, state, rng) => {
			if (state.focus !== 'editor') await focusEditor(page);
			await simulateIMECompositionCancel(page, rng);
		},
	},
];
