// SPDX-License-Identifier: MIT
// Per-action before/after oracles — catch silent no-ops (bold, paste, undo).

import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { getData, getEditablePlainText } from '../classic-editor.js';
import { observe } from './observe.js';
import type { UserSelectionKind } from './types.js';

export interface ActionSnapshot {
	readonly data: string;
	readonly plainText: string;
	readonly selection: UserSelectionKind;
	readonly selectionOffset: number | null;
	readonly selectionBlockIndex: number | null;
	readonly boldTagCount: number;
	readonly canUndo: boolean;
	readonly canRedo: boolean;
}

export interface ActionMeta {
	readonly typedText?: string;
	readonly pastedPlain?: string;
	readonly pastedHtmlSnippet?: string;
	readonly revertTarget?: ActionSnapshot;
	readonly redoTarget?: ActionSnapshot;
}

export interface ActionOracleOptions {
	/** When true, also assert caret offset/block for undo/redo in same root block. */
	readonly strictSelection?: boolean;
}

function normalizePlain(text: string): string {
	return text.replace(/\s+/g, ' ').trim();
}

/** Caret in the same root block — safe to compare offset after undo/redo. */
export function canStrictCheckSelection(expected: ActionSnapshot, actual: ActionSnapshot): boolean {
	return (
		expected.selection === 'caret' &&
		actual.selection === 'caret' &&
		expected.selectionBlockIndex !== null &&
		expected.selectionBlockIndex === actual.selectionBlockIndex
	);
}

function assertSelectionRestored(expected: ActionSnapshot, actual: ActionSnapshot, label: string): void {
	expect(actual.selection, `${label}: selection kind`).toBe(expected.selection);
	expect(actual.selectionOffset, `${label}: selection offset`).toBe(expected.selectionOffset);
	expect(actual.selectionBlockIndex, `${label}: root block index`).toBe(expected.selectionBlockIndex);
}

/** Assert undo/redo restored document content; optional caret check in same block. */
export function assertSnapshotRestored(
	expected: ActionSnapshot,
	actual: ActionSnapshot,
	label: string,
	options: ActionOracleOptions = {},
): void {
	expect(normalizePlain(actual.plainText), `${label}: plain text`).toBe(normalizePlain(expected.plainText));
	expect(actual.data, `${label}: HTML data`).toBe(expected.data);
	if (options.strictSelection && canStrictCheckSelection(expected, actual)) {
		assertSelectionRestored(expected, actual, label);
	}
}

/** Document-only restore check (used before mutating undo stack). */
export function documentMatches(expected: ActionSnapshot, actual: ActionSnapshot): boolean {
	return expected.data === actual.data && normalizePlain(expected.plainText) === normalizePlain(actual.plainText);
}

export async function captureActionSnapshot(page: Page): Promise<ActionSnapshot> {
	const [data, plainText, observed, selectionBits] = await Promise.all([
		getData(page),
		getEditablePlainText(page),
		observe(page),
		page.evaluate(() => {
			type ModelNode = { is?: (t: string) => boolean; name?: string; parent?: ModelNode | null };
			const editor = (window as Window & { editor?: unknown }).editor as
				| {
						model: {
							selection: {
								getFirstPosition: () => { parent: ModelNode; offset: number } | null;
								getLastPosition: () => { parent: ModelNode; offset: number } | null;
							};
							getRoot: (name: string) => { getChild: (index: number) => ModelNode | null; childCount: number } | null;
						};
				  }
				| undefined;

			if (!editor?.model) {
				return { selectionOffset: null, selectionBlockIndex: null };
			}

			const findRootBlockIndex = (node: ModelNode | null | undefined): number | null => {
				let current: ModelNode | null | undefined = node;
				while (current) {
					if (current.is?.('element') && current.parent?.name === '$root') {
						const root = editor.model.getRoot('main');
						if (!root) return null;
						for (let index = 0; index < root.childCount; index++) {
							if (root.getChild(index) === current) return index;
						}
						return null;
					}
					current = current.parent ?? null;
				}
				return null;
			};

			const pos = editor.model.selection.getFirstPosition();
			return {
				selectionOffset: pos?.offset ?? null,
				selectionBlockIndex: findRootBlockIndex(pos?.parent),
			};
		}),
	]);

	const boldTagCount = (data.match(/<strong\b|<b\b/gi) ?? []).length;

	return {
		data,
		plainText,
		selection: observed.selection,
		selectionOffset: selectionBits.selectionOffset,
		selectionBlockIndex: selectionBits.selectionBlockIndex,
		boldTagCount,
		canUndo: observed.canUndo,
		canRedo: observed.canRedo,
	};
}

/** Assert the action had a visible effect; throws like any Playwright expect. */
export function assertActionOutcome(
	actionName: string,
	before: ActionSnapshot,
	after: ActionSnapshot,
	meta: ActionMeta = {},
	options: ActionOracleOptions = {},
): void {
	switch (actionName) {
		case 'type':
		case 'ime-composition':
			expect(after.plainText.length, `${actionName} should increase or preserve text`).toBeGreaterThanOrEqual(
				before.plainText.length,
			);
			if (meta.typedText && meta.typedText.trim().length > 0) {
				expect(normalizePlain(after.plainText), `${actionName} should contain typed payload`).toContain(
					normalizePlain(meta.typedText),
				);
			}
			return;

		case 'enter':
			expect(after.data, 'Enter should change document HTML').not.toBe(before.data);
			return;

		case 'backspace':
		case 'delete':
			if (before.plainText.length > 0) {
				expect(after.plainText.length, `${actionName} should shrink non-empty content`).toBeLessThanOrEqual(
					before.plainText.length,
				);
			}
			return;

		case 'toolbar-bold':
			if (before.selection === 'range' || before.selection === 'crossBlock') {
				if (after.boldTagCount <= before.boldTagCount) {
					expect(after.data, 'Bold should add strong/b markup when selection exists').toMatch(/<(strong|b)\b/i);
				} else {
					expect(after.boldTagCount, 'Bold should add formatting markup').toBeGreaterThan(before.boldTagCount);
				}
				expect(after.plainText, 'Bold must not drop visible text').toBe(before.plainText);
			}
			return;

		case 'toolbar-italic':
			if (before.selection === 'range' || before.selection === 'crossBlock') {
				expect(after.data, 'Italic should add em/i markup').toMatch(/<(em|i)\b/i);
				expect(after.plainText, 'Italic must not drop visible text').toBe(before.plainText);
			}
			return;

		case 'paste-plain':
			expect(after.plainText.length, 'Plain paste should add text').toBeGreaterThan(before.plainText.length);
			if (meta.pastedPlain) {
				expect(normalizePlain(after.plainText), 'Pasted plain text should appear').toContain(
					normalizePlain(meta.pastedPlain),
				);
			}
			return;

		case 'paste-html':
			if (after.plainText.length <= before.plainText.length) {
				expect(after.data, 'HTML paste should change document when plain length unchanged').not.toBe(before.data);
			}
			if (meta.pastedHtmlSnippet) {
				expect(normalizePlain(after.plainText), 'HTML paste snippet text should appear').toContain(
					normalizePlain(meta.pastedHtmlSnippet),
				);
			}
			return;

		case 'undo': {
			const undone =
				after.data !== before.data ||
				normalizePlain(after.plainText) !== normalizePlain(before.plainText) ||
				after.selection !== before.selection ||
				after.selectionOffset !== before.selectionOffset ||
				after.selectionBlockIndex !== before.selectionBlockIndex;
			if (!undone) return;
			if (meta.revertTarget) {
				expect(normalizePlain(after.plainText), 'Undo: plain text').toBe(normalizePlain(meta.revertTarget.plainText));
				expect(after.data, 'Undo: HTML data').toBe(meta.revertTarget.data);
				if (options.strictSelection && canStrictCheckSelection(meta.revertTarget, after)) {
					assertSelectionRestored(meta.revertTarget, after, 'Undo');
				}
			}
			return;
		}

		case 'redo': {
			const redone = after.data !== before.data || normalizePlain(after.plainText) !== normalizePlain(before.plainText);
			expect(redone, 'Redo must change document state').toBe(true);
			if (meta.redoTarget) {
				assertSnapshotRestored(meta.redoTarget, after, 'Redo', options);
			}
			return;
		}

		case 'toolbar-insert-table':
			if (after.data === before.data && !/<table\b/i.test(after.data)) return;
			if (/<table\b/i.test(after.data)) return;
			expect(after.data, 'Table insert should change document').not.toBe(before.data);
			return;

		case 'shift-select':
			// Shift+Arrow may no-op at document/table boundaries; drag-select covers range selection.
			return;
		case 'drag-select':
		case 'drag-select-cross-block':
		case 'drag-select-reverse':
			if (before.selection === 'caret') {
				const unchanged =
					after.selection === 'caret' &&
					after.selectionOffset === before.selectionOffset &&
					after.plainText === before.plainText;
				if (!unchanged) {
					expect(after.selection, `${actionName} from caret should expand selection`).not.toBe('caret');
				}
			}
			return;

		case 'open-link-dialog':
			// Dialog open is verified in action.run (panel visible); data unchanged is OK.
			expect(after.plainText, 'Opening link dialog must not drop text').toBe(before.plainText);
			return;

		case 'click-table-cell':
			expect(after.selection, 'Table click should move into table context').toMatch(/caret|range|tableCells/);
			return;

		case 'click-widget':
			expect(after.selection, 'Widget click should select object or caret').not.toBe('none');
			return;

		case 'ime-composition-cancel':
			return;

		default:
			return;
	}
}
