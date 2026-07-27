// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { TABLE, TABLE_LAYOUT, TABLE_PLAIN_OUTPUT, TABLE_WIDTH } from '@editor-clone/table';
import type { EmailCompatibilityReport, NormalizedEmailHelperConfig } from './config.js';

export interface EmailHelperCommandOptions {
	readonly tableWidth?: string | null;
}

/** Applies the email-composition baseline to model content without deleting unsupported content. */
export default class EmailHelperCommand extends Command {
	constructor(private readonly _config: NormalizedEmailHelperConfig) {
		super();
	}

	override execute(options: EmailHelperCommandOptions = {}): EmailCompatibilityReport {
		const editor = this.editor;
		if (!editor) return emptyReport();
		let report = emptyReport();
		const tableWidth = normalizeCommandWidth(options.tableWidth, this._config.tableWidth);

		editor.model.change(writer => {
			const root = editor.model.getRoot('main');
			if (!root) return;
			const tables = collectTables(root);
			for (const table of tables) {
				writer.setAttribute(TABLE_LAYOUT, 'layout', table);
				writer.setAttribute(TABLE_PLAIN_OUTPUT, true, table);
				if (tableWidth !== null) writer.setAttribute(TABLE_WIDTH, tableWidth, table);
			}
			report = summarizeTables(tables, tableWidth !== null);
		});

		this._config.onApply?.(report);
		this.refresh();
		return report;
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor?.model.getRoot('main'));
	}

	protected _getValue(): EmailCompatibilityReport {
		const root = this.editor?.model.getRoot('main');
		return root ? summarizeTables(collectTables(root), this._config.tableWidth !== null) : emptyReport();
	}
}

function collectTables(root: model.Element): model.Element[] {
	const tables: model.Element[] = [];
	const visit = (element: model.Element): void => {
		if (element.name === TABLE) tables.push(element);
		for (const child of element.getChildren()) {
			if (child instanceof model.Element) visit(child);
		}
	};
	visit(root);
	return tables;
}

function summarizeTables(tables: readonly model.Element[], countWidth: boolean): EmailCompatibilityReport {
	let plainOutputTables = 0;
	let layoutTables = 0;
	let widthTables = 0;
	for (const table of tables) {
		if (table.getAttribute(TABLE_PLAIN_OUTPUT) === true) plainOutputTables++;
		if (table.getAttribute(TABLE_LAYOUT) === 'layout') layoutTables++;
		if (countWidth && table.getAttribute(TABLE_WIDTH)) widthTables++;
	}
	return { tables: tables.length, plainOutputTables, layoutTables, widthTables };
}

function emptyReport(): EmailCompatibilityReport {
	return { tables: 0, plainOutputTables: 0, layoutTables: 0, widthTables: 0 };
}

function normalizeCommandWidth(value: string | null | undefined, fallback: string | null): string | null {
	if (value === undefined) return fallback;
	if (value === null) return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (/^(?:\d+(?:\.\d+)?(?:px|em|rem|%)|auto)$/i.test(trimmed)) return trimmed;
	return fallback;
}
