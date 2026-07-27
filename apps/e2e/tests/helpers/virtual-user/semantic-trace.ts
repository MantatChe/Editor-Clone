// SPDX-License-Identifier: MIT
// Semantic operation traces — structure only, never document body text.

import type { Page } from '@playwright/test';
import type { UserFocus, UserSelectionKind } from './types.js';

export type SemanticOperationKind = 'beforeinput' | 'keydown' | 'paste' | 'focus' | 'composition';

export interface SemanticOperation {
	readonly seq: number;
	readonly kind: SemanticOperationKind;
	readonly inputType?: string;
	readonly key?: string;
	readonly blockType: string;
	readonly blockIndex: number;
	readonly selection: UserSelectionKind;
	readonly focus: UserFocus;
	readonly focusChangedRecently: boolean;
}

export interface SemanticTrace {
	readonly seed?: number;
	readonly recordedAt: string;
	readonly operations: readonly SemanticOperation[];
}

declare global {
	interface Window {
		__editorSemanticTrace?: SemanticOperation[];
		__editorSemanticTraceFocusChanged?: boolean;
		__editorSemanticTraceInstalled?: boolean;
	}
}

const RECORDER_SOURCE = `
(() => {
	if (window.__editorSemanticTraceInstalled) return;
	window.__editorSemanticTraceInstalled = true;
	window.__editorSemanticTrace = window.__editorSemanticTrace ?? [];
	window.__editorSemanticTraceFocusChanged = false;
	let seq = window.__editorSemanticTrace.length;

	function modelContext() {
		const editor = window.editor;
		if (!editor?.model) {
			return { blockType: 'unknown', blockIndex: -1, selection: 'none' };
		}
		const selection = editor.model.selection;
		const pos = selection.getFirstPosition?.();
		let blockType = 'unknown';
		let blockIndex = -1;
		if (pos) {
			let node = pos.parent;
			while (node && node.name !== '$root') {
				if (node.parent?.name === '$root' && node.name) {
					blockType = node.name;
					const root = editor.model.getRoot('main');
					if (root) {
						for (let i = 0; i < root.childCount; i++) {
							if (root.getChild(i) === node) {
								blockIndex = i;
								break;
							}
						}
					}
					break;
				}
				node = node.parent;
			}
		}
		let selectionKind = 'none';
		if (selection.isCollapsed) selectionKind = 'caret';
		else {
			const range = [...selection.getRanges()][0];
			if (range) {
				const startRoot = (() => {
					let n = range.start.parent;
					while (n && n.parent?.name !== '$root') n = n.parent;
					return n;
				})();
				const endRoot = (() => {
					let n = range.end.parent;
					while (n && n.parent?.name !== '$root') n = n.parent;
					return n;
				})();
				if (startRoot && endRoot && startRoot !== endRoot) selectionKind = 'crossBlock';
				else selectionKind = 'range';
			}
		}
		return { blockType, blockIndex, selection: selectionKind };
	}

	function detectFocus() {
		const active = document.activeElement;
		if (!active) return 'outside';
		if (active.closest('[role="dialog"], .ck-dialog') || active.getAttribute('role') === 'dialog') return 'dialog';
		const toolbar = document.querySelector('[role="toolbar"][aria-label="Editor toolbar"]');
		if (toolbar && toolbar.contains(active)) return 'toolbar';
		const editable = document.querySelector('[data-editor-clone-editable="true"]');
		if (editable && (editable === active || editable.contains(active))) return 'editor';
		return 'outside';
	}

	function push(kind, extra) {
		const ctx = modelContext();
		window.__editorSemanticTrace.push({
			seq: ++seq,
			kind,
			blockType: ctx.blockType,
			blockIndex: ctx.blockIndex,
			selection: ctx.selection,
			focus: detectFocus(),
			focusChangedRecently: Boolean(window.__editorSemanticTraceFocusChanged),
			...extra,
		});
		window.__editorSemanticTraceFocusChanged = false;
	}

	document.addEventListener('focusin', () => {
		window.__editorSemanticTraceFocusChanged = true;
		push('focus', {});
	}, true);

	const attach = () => {
		const el = document.querySelector('[data-editor-clone-editable="true"]');
		if (!el || el.__editorSemanticTraceBound) return;
		el.__editorSemanticTraceBound = true;
		el.addEventListener('beforeinput', (event) => {
			push('beforeinput', { inputType: event.inputType });
		}, true);
		el.addEventListener('keydown', (event) => {
			if (event.isComposing) return;
			push('keydown', { key: event.key });
		}, true);
		el.addEventListener('paste', () => {
			push('paste', {});
		}, true);
		el.addEventListener('compositionstart', () => {
			push('composition', { inputType: 'compositionstart' });
		}, true);
		el.addEventListener('compositionend', () => {
			push('composition', { inputType: 'compositionend' });
		}, true);
	};

	attach();
	const observer = new MutationObserver(() => attach());
	const root = document.querySelector('[data-editor-clone-editable="true"]')?.parentElement;
	if (root) observer.observe(root, { childList: true, subtree: true });
})();
`;

/** Install semantic trace hooks (no body text). Idempotent per page. */
export async function installSemanticRecorder(page: Page): Promise<void> {
	await page.addInitScript({ content: RECORDER_SOURCE });
	await page.evaluate(recorderSource => {
		// Re-run after editor boot on the live document.
		const run = new Function(recorderSource) as () => void;
		run();
	}, RECORDER_SOURCE);
}

export async function clearSemanticTrace(page: Page): Promise<void> {
	await page.evaluate(() => {
		window.__editorSemanticTrace = [];
	});
}

export async function readSemanticTrace(page: Page): Promise<readonly SemanticOperation[]> {
	return page.evaluate(() => [...(window.__editorSemanticTrace ?? [])]);
}

export function serializeSemanticTrace(trace: SemanticTrace): string {
	return `${JSON.stringify(trace, null, 2)}\n`;
}

export function parseSemanticTrace(json: string): SemanticTrace {
	const parsed = JSON.parse(json) as SemanticTrace;
	if (!Array.isArray(parsed.operations)) {
		throw new Error('Invalid semantic trace: missing operations array');
	}
	return parsed;
}
