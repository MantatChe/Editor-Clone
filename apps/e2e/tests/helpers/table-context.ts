// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { setData } from './classic-editor.js';

export async function refreshCommands(page: Page): Promise<void> {
	await page.evaluate(() => {
		const editor = (window as Window & { editor: { commands: Iterable<[string, { refresh: () => void }]> } })
			.editor;
		for (const [, command] of editor.commands) command.refresh();
	});
}

export async function selectFirstTableCellRange(page: Page, start: number, end: number): Promise<void> {
	await page.evaluate(
		([rangeStart, rangeEnd]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			type ModelElement = {
				readonly name: string;
				getChild(index: number): ModelElement;
				getChildren(): Iterable<ModelElement>;
			};
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (n: string) => { getChildren: () => Iterable<ModelElement> };
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				const table = [...root.getChildren()].find(child => child.name === 'table')!;
				let paragraph: ModelElement | undefined;
				for (const row of table.getChildren()) {
					if (row.name !== 'tableRow') continue;
					for (const cell of row.getChildren()) {
						if (cell.name === 'tableCell' || cell.name === 'tableHeaderCell') {
							paragraph = cell.getChild(0);
							break;
						}
					}
					if (paragraph) break;
				}
				if (!paragraph) throw new Error('no table cell paragraph');
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(paragraph, rangeStart as number),
						writer.createPositionAt(paragraph, rangeEnd as number),
					),
				);
			});
			editor.editing.forceRender();
		},
		[start, end],
	);
	await refreshCommands(page);
}

export async function selectFirstTableCell(page: Page): Promise<void> {
	await page.evaluate(() => {
		type W = {
			createPositionAt: (target: unknown, offset: number | 'end') => unknown;
			setSelection: (position: unknown) => void;
		};
		type ModelElement = {
			readonly name: string;
			getChild(index: number): ModelElement;
			getChildren(): Iterable<ModelElement>;
		};
		const editor = (
			window as Window & {
				editor: {
					model: {
						change: (fn: (w: W) => void) => void;
						getRoot: (n: string) => { getChildren: () => Iterable<ModelElement> };
					};
					editing?: { forceRender: () => void };
				};
			}
		).editor;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const table = [...root.getChildren()].find(child => child.name === 'table')!;
			let paragraph: ModelElement | undefined;
			for (const row of table.getChildren()) {
				if (row.name !== 'tableRow') continue;
				for (const cell of row.getChildren()) {
					if (cell.name === 'tableCell' || cell.name === 'tableHeaderCell') {
						paragraph = cell.getChild(0);
						break;
					}
				}
				if (paragraph) break;
			}
			if (!paragraph) throw new Error('no table cell paragraph');
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});
		editor.editing?.forceRender();
	});
	await refreshCommands(page);
}

export async function selectTableCells(
	page: Page,
	fromRow: number,
	fromColumn: number,
	toRow: number,
	toColumn: number,
): Promise<void> {
	await page.evaluate(
		([fr, fc, tr, tc]) => {
			const editor = (
				window as Window & {
					editor: {
						execute: (name: string, options?: unknown) => void;
						commands: Iterable<[string, { refresh: () => void }]>;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('selectTableCells', { fromRow: fr, fromColumn: fc, toRow: tr, toColumn: tc });
		},
		[fromRow, fromColumn, toRow, toColumn],
	);
	await refreshCommands(page);
}

export async function seedSimpleTable(page: Page): Promise<void> {
	await setData(
		page,
		'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
	);
	await selectFirstTableCell(page);
}

export async function seedBlockImage(page: Page, src: string, alt = 'probe'): Promise<number> {
	await setData(page, `<figure class="image"><img src="${src}" alt="${alt}"></figure>`);
	return page.evaluate(() => {
		const root = (
			window as Window & {
				editor: {
					model: {
						getRoot: (n: string) => { childCount: number; getChild: (i: number) => { name: string } };
					};
				};
			}
		).editor.model.getRoot('main');
		for (let i = 0; i < root.childCount; i++) {
			if (root.getChild(i).name === 'image') return i;
		}
		throw new Error('image block missing');
	});
}
