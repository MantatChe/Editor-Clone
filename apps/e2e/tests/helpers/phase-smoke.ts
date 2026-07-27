// SPDX-License-Identifier: MIT

import { expect, type Page } from '@playwright/test';
import { CLASSIC_DEMO, expectEditorHtmlIsParseable, waitForClassicEditor } from './classic-editor.js';
import { bootEditor, expectEditorEffects, type EditorEffectExpectation } from './toolbar-pointer.js';

export const PHASE_SMOKE_HARNESS = '/slices/P22-smoke/index.html';

export interface PhaseSmokeHarnessResult {
	readonly ok: true;
	readonly phase: string;
	readonly flow: string;
	readonly summary: Record<string, unknown>;
}

export interface ClassicSmokeProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	run(page: Page): Promise<void>;
	readonly expect?: EditorEffectExpectation;
}

export async function bootClassicPhaseSmoke(page: Page, query = '?probes=1'): Promise<void> {
	await waitForClassicEditor(page, `${CLASSIC_DEMO}${query}`);
}

export async function runSelectedClassicProbe(page: Page, probe: ClassicSmokeProbe): Promise<void> {
	await bootEditor(page);
	await probe.run(page);
	if (probe.expect) await expectEditorEffects(page, probe.expect);
	await expectEditorHtmlIsParseable(page);
}

export async function runPhaseSmokeHarness(page: Page, phase: string, flow: string): Promise<PhaseSmokeHarnessResult> {
	await page.goto(PHASE_SMOKE_HARNESS, { waitUntil: 'domcontentloaded' });
	await expect(page.locator('#phase-smoke-status')).toHaveText('ready');
	return page.evaluate(
		async ([phaseName, flowName]) => {
			const win = window as Window & {
				__editorPhaseSmoke?: {
					run(phase: string, flow: string): Promise<PhaseSmokeHarnessResult>;
				};
			};
			if (!win.__editorPhaseSmoke) throw new Error('P22 phase smoke harness did not boot');
			return win.__editorPhaseSmoke.run(phaseName, flowName);
		},
		[phase, flow] as const,
	);
}

export async function executeEditor<T = unknown>(page: Page, command: string, payload?: unknown): Promise<T> {
	return page.evaluate(
		([name, options]) => {
			const editor = (window as Window & { editor: { execute: (command: string, value?: unknown) => unknown } })
				.editor;
			return editor.execute(name as string, options);
		},
		[command, payload] as const,
	) as Promise<T>;
}

export async function getSelectionSnapshot(page: Page): Promise<{ parentName: string; offset: number }> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						selection: {
							getFirstPosition: () => { parent: { name?: string; rootName?: string }; offset: number };
						};
					};
				};
			}
		).editor;
		const position = editor.model.selection.getFirstPosition();
		if (position.parent.name === '$root') {
			return {
				parentName: `$root:${position.parent.rootName ?? 'main'}`,
				offset: position.offset,
			};
		}
		return {
			parentName: position.parent.name ?? `$root:${position.parent.rootName ?? 'main'}`,
			offset: position.offset,
		};
	});
}

export async function getFirstModelBlock(page: Page): Promise<{
	name: string;
	language: string | null;
	title: string | null;
	lineNumbers: boolean;
}> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						getRoot: (name: string) => {
							getChild: (index: number) => { name: string; getAttribute: (key: string) => unknown };
						} | null;
					};
				};
			}
		).editor;
		const block = editor.model.getRoot('main')!.getChild(0);
		const language = block.getAttribute('language');
		const title = block.getAttribute('codeTitle');
		return {
			name: block.name,
			language: typeof language === 'string' ? language : null,
			title: typeof title === 'string' ? title : null,
			lineNumbers: block.getAttribute('codeLineNumbers') === true,
		};
	});
}

export async function getNamedModelBlocks(
	page: Page,
	name: string,
	attributeNames: readonly string[],
): Promise<Array<Record<string, string | null>>> {
	return page.evaluate(
		([modelName, attrs]) => {
			const editor = (
				window as Window & {
					editor: {
						model: {
							getRoot: (name: string) => {
								getChildren: () => Iterable<{
									name: string;
									getAttribute: (key: string) => unknown;
								}>;
							} | null;
						};
					};
				}
			).editor;
			const out: Array<Record<string, string | null>> = [];
			for (const child of editor.model.getRoot('main')!.getChildren()) {
				if (child.name !== modelName) continue;
				const entry: Record<string, string | null> = { name: child.name };
				for (const attr of attrs) {
					const value = child.getAttribute(attr);
					entry[attr] = typeof value === 'string' ? value : null;
				}
				out.push(entry);
			}
			return out;
		},
		[name, attributeNames] as const,
	);
}

export async function setComposing(page: Page, value: boolean): Promise<void> {
	await page.evaluate(isComposing => {
		const editor = (
			window as Window & {
				editor: { editing: { view: { _setComposing?: (value: boolean) => void }; forceRender: () => void } };
			}
		).editor;
		editor.editing.view._setComposing?.(isComposing as boolean);
		editor.editing.forceRender();
	}, value);
}
