// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import type { UserBlockSnapshot, UserFocus, UserSelectionKind, UserState } from './types.js';

interface ObservedModelState {
	readonly blocks: UserBlockSnapshot[];
	readonly selection: UserSelectionKind;
	readonly canUndo: boolean;
	readonly canRedo: boolean;
	readonly hasTable: boolean;
	readonly hasWidget: boolean;
	readonly canFormatInline: boolean;
	readonly canOpenLink: boolean;
}

const WIDGET_BLOCK_TYPES = new Set([
	'image',
	'mediaEmbed',
	'audioEmbed',
	'htmlEmbed',
	'horizontalLine',
	'pageBreak',
	'details',
	'admonition',
	'mathBlock',
	'richEmbedCard',
]);

/** Snapshot editor model + page focus for the virtual-user state machine. */
export async function observe(page: Page): Promise<UserState> {
	const [modelState, focus, dialogOpen] = await Promise.all([
		readModelState(page),
		detectFocus(page),
		page.locator('[role="dialog"]:visible, .ck-dialog:visible').count().then(n => n > 0),
	]);

	return {
		focus,
		selection: modelState.selection,
		blocks: modelState.blocks,
		canUndo: modelState.canUndo,
		canRedo: modelState.canRedo,
		hasTable: modelState.hasTable,
		hasWidget: modelState.hasWidget,
		dialogOpen,
		canFormatInline: modelState.canFormatInline,
		canOpenLink: modelState.canOpenLink,
	};
}

async function readModelState(page: Page): Promise<ObservedModelState> {
	return page.evaluate(widgetTypes => {
		function isTableContext(name: string | undefined): boolean {
			return name === 'tableCell' || name === 'tableRow' || name === 'table';
		}

		const editor = (window as Window & { editor?: unknown }).editor as
			| {
					model: {
						getRoot: (name: string) => {
							childCount: number;
							getChild: (index: number) => ModelNode | null;
						} | null;
						selection: {
							isCollapsed: boolean;
							getRanges: () => Iterable<ModelRange>;
						};
					};
					commands: {
						has: (name: string) => boolean;
						get: (name: string) => { isEnabled?: boolean } | undefined;
					};
			  }
			| undefined;

		if (!editor?.model) {
			return {
				blocks: [],
				selection: 'none' as const,
				canUndo: false,
				canRedo: false,
				hasTable: false,
				hasWidget: false,
				canFormatInline: false,
				canOpenLink: false,
			};
		}

		type ModelNode = {
			is?: (type: string) => boolean;
			name?: string;
			data?: string;
			offsetSize?: number;
			getChildren?: () => Iterable<ModelNode>;
			parent?: ModelNode | null;
		};
		type ModelRange = { start: { parent: ModelNode; offset: number }; end: { parent: ModelNode; offset: number } };

		const root = editor.model.getRoot('main');
		const blocks: UserBlockSnapshot[] = [];
		if (root) {
			for (let index = 0; index < root.childCount; index++) {
				const child = root.getChild(index);
				if (!child?.is?.('element') || !child.name) continue;
				let textLength = 0;
				const walk = (node: ModelNode): void => {
					if (node.is?.('text') && typeof node.data === 'string') textLength += node.data.length;
					if (node.is?.('element')) {
						for (const nested of node.getChildren?.() ?? []) walk(nested);
					}
				};
				walk(child);
				blocks.push({ index, type: child.name, textLength });
			}
		}

		const ranges = [...editor.model.selection.getRanges()];
		const inTable = (pos: ModelRange['start']): boolean => {
			let node: ModelNode | null | undefined = pos.parent;
			while (node) {
				if (isTableContext(node.name)) return true;
				node = node.parent ?? null;
			}
			return false;
		};

		let selection: UserSelectionKind = 'none';
		if (ranges.length === 0) {
			selection = 'none';
		} else if (editor.model.selection.isCollapsed) {
			const pos = ranges[0]?.start ?? null;
			if (pos && inTable(pos)) {
				selection = 'tableCells';
			} else {
				selection = 'caret';
			}
		} else {
			const findRootBlock = (pos: ModelRange['start']): ModelNode | null => {
				let node: ModelNode | null | undefined = pos.parent;
				while (node) {
					if (node.is?.('element') && node.parent?.name === '$root') return node;
					node = node.parent ?? null;
				}
				return null;
			};

			const startBlock = findRootBlock(ranges[0]!.start);
			const endBlock = findRootBlock(ranges[0]!.end);
			if (inTable(ranges[0]!.start) || inTable(ranges[0]!.end)) {
				selection = 'tableCells';
			} else if (startBlock && endBlock && startBlock !== endBlock) {
				selection = 'crossBlock';
			} else {
				selection = 'range';
			}
		}

		const undo = editor.commands.has('undo') ? editor.commands.get('undo') : undefined;
		const redo = editor.commands.has('redo') ? editor.commands.get('redo') : undefined;
		const bold = editor.commands.has('bold') ? editor.commands.get('bold') : undefined;
		const link = editor.commands.has('link') ? editor.commands.get('link') : undefined;

		const hasTable = blocks.some(block => block.type === 'table');
		const hasWidget = blocks.some(block => (widgetTypes as string[]).includes(block.type));

		return {
			blocks,
			selection,
			canUndo: Boolean(undo?.isEnabled),
			canRedo: Boolean(redo?.isEnabled),
			hasTable,
			hasWidget,
			canFormatInline: Boolean(bold?.isEnabled),
			canOpenLink: Boolean(link?.isEnabled),
		};
	}, [...WIDGET_BLOCK_TYPES]);
}

async function detectFocus(page: Page): Promise<UserFocus> {
	return page.evaluate(() => {
		const active = document.activeElement;
		if (!active) return 'outside' as const;

		if (
			active.closest('[role="dialog"]') ||
			active.closest('.ck-dialog') ||
			active.getAttribute('role') === 'dialog'
		) {
			return 'dialog' as const;
		}

		const toolbar = document.querySelector('[role="toolbar"][aria-label="Editor toolbar"]');
		if (toolbar && (toolbar.contains(active) || active.closest('[role="toolbar"]') === toolbar)) {
			return 'toolbar' as const;
		}

		const editable = document.querySelector('[data-editor-clone-editable="true"]');
		if (editable && (editable === active || editable.contains(active))) {
			return 'editor' as const;
		}

		return 'outside' as const;
	});
}

export function pickRandomBlock(state: UserState, rng: () => number): UserBlockSnapshot | null {
	if (state.blocks.length === 0) return null;
	return state.blocks[Math.floor(rng() * state.blocks.length)]!;
}

export function pickTextBlock(state: UserState, rng: () => number): UserBlockSnapshot | null {
	const candidates = state.blocks.filter(block => block.textLength > 0);
	if (candidates.length === 0) return null;
	return candidates[Math.floor(rng() * candidates.length)]!;
}

export function pickParagraphBlock(state: UserState, rng: () => number): UserBlockSnapshot | null {
	const candidates = state.blocks.filter(block => block.type === 'paragraph');
	if (candidates.length === 0) return null;
	return candidates[Math.floor(rng() * candidates.length)]!;
}

export type CaretAnchor = 'start' | 'middle' | 'end' | 'random';

export function pickCaretAnchor(rng: () => number): CaretAnchor {
	const roll = rng();
	if (roll < 0.2) return 'start';
	if (roll < 0.45) return 'middle';
	if (roll < 0.7) return 'end';
	return 'random';
}
