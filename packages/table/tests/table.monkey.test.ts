// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { TestEditor } from './_helpers.js';
import { TABLE_CELL } from '../src/index.js';
import { model } from '@editor-clone/engine';

type Op =
	| { kind: 'seed' }
	| { kind: 'insertTableRowAbove' }
	| { kind: 'insertTableRowBelow' }
	| { kind: 'insertTableColumnLeft' }
	| { kind: 'insertTableColumnRight' }
	| { kind: 'deleteTableRow' }
	| { kind: 'deleteTableColumn' }
	| { kind: 'merge' }
	| { kind: 'split' }
	| { kind: 'resize'; width: string }
	| { kind: 'captionOn'; text: string }
	| { kind: 'captionOff' }
	| { kind: 'tableProps'; width: string; alignment: 'left' | 'center' | 'right' | 'default' }
	| { kind: 'cellProps'; width: string; background: string; header: boolean };

type ResizeOp = Extract<Op, { kind: 'resize' }>;
type CaptionOnOp = Extract<Op, { kind: 'captionOn' }>;
type TablePropsOp = Extract<Op, { kind: 'tableProps' }>;
type CellPropsOp = Extract<Op, { kind: 'cellProps' }>;

describe('Table monkey property', () => {
	it('table commands do not crash under random mixed operations', async () => {
		const opArb = fc.array(
			fc.oneof(
				fc.constant<Op>({ kind: 'seed' }),
				fc.constant<Op>({ kind: 'insertTableRowAbove' }),
				fc.constant<Op>({ kind: 'insertTableRowBelow' }),
				fc.constant<Op>({ kind: 'insertTableColumnLeft' }),
				fc.constant<Op>({ kind: 'insertTableColumnRight' }),
				fc.constant<Op>({ kind: 'deleteTableRow' }),
				fc.constant<Op>({ kind: 'deleteTableColumn' }),
				fc.constant<Op>({ kind: 'merge' }),
				fc.constant<Op>({ kind: 'split' }),
				fc.record({
					kind: fc.constant<'resize'>('resize'),
					width: fc.constantFrom('90px', '150px', '10%', ''),
				}),
				fc.record({
					kind: fc.constant<'captionOn'>('captionOn'),
					text: fc.constantFrom('x', 'Cap', 'Longer caption'),
				}),
				fc.constant<Op>({ kind: 'captionOff' }),
				fc.record({
					kind: fc.constant<'tableProps'>('tableProps'),
					width: fc.constantFrom('100%', '80%', '480px', ''),
					alignment: fc.constantFrom('left', 'center', 'right', 'default'),
				}),
				fc.record({
					kind: fc.constant<'cellProps'>('cellProps'),
					width: fc.constantFrom('60px', '', '12%'),
					background: fc.constantFrom('#ffeeaa', 'red', ''),
					header: fc.boolean(),
				}),
			),
			{ minLength: 1, maxLength: 25 },
		);

		const runOnce = async (ops: Op[]) => {
			const editor = await TestEditor.create();
			seedDefaultTable(editor);
			for (let i = 0; i < ops.length; i++) {
				editor.model.change(_writer => {
					for (const [, command] of editor.commands) command.refresh();
				});

				switch (ops[i]?.kind) {
					case 'seed':
						seedDefaultTable(editor);
						break;
					case 'insertTableRowAbove':
						editor.execute('insertTableRowAbove');
						break;
					case 'insertTableRowBelow':
						editor.execute('insertTableRowBelow');
						break;
					case 'insertTableColumnLeft':
						editor.execute('insertTableColumnLeft');
						break;
					case 'insertTableColumnRight':
						editor.execute('insertTableColumnRight');
						break;
					case 'deleteTableRow':
						editor.execute('deleteTableRow');
						break;
					case 'deleteTableColumn':
						editor.execute('deleteTableColumn');
						break;
					case 'merge':
						editor.execute('selectTableCells', {
							fromRow: 0,
							fromColumn: 0,
							toRow: 1,
							toColumn: 1,
						});
						editor.execute('mergeTableCells');
						break;
					case 'split':
						editor.execute('splitTableCell');
						break;
					case 'resize':
						editor.execute('resizeTableColumn', { width: (ops[i] as ResizeOp).width });
						break;
					case 'captionOn':
						editor.execute('toggleTableCaption', { text: (ops[i] as CaptionOnOp).text });
						break;
					case 'captionOff':
						editor.execute('toggleTableCaption');
						break;
					case 'tableProps': {
						const op = ops[i] as TablePropsOp;
						editor.execute('tableProperties', { width: op.width, alignment: op.alignment });
						break;
					}
					case 'cellProps': {
						const op = ops[i] as CellPropsOp;
						editor.execute('cellProperties', {
							width: op.width,
							background: op.background,
							header: op.header,
						});
						break;
					}
				}

				editor.editing?.forceRender();
				const data = editor.getData();
				expect(() => {
					editor.setData(data);
				}).not.toThrow();
			}

			await editor.destroy();
		};

		await fc.assert(fc.asyncProperty(opArb, runOnce), {
			numRuns: 120,
		});
	}, 30000);
});

function seedDefaultTable(editor: TestEditor): void {
	editor.setData(
		'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
	);
	selectFirstCell(editor);
}

function selectFirstCell(editor: TestEditor): void {
	const root = editor.model.getRoot('main')!;
	const table = [...root.getChildren()].find(
		(child): child is model.Element => child instanceof model.Element && child.name === 'table',
	);
	if (!table) return;
	const firstRow = table.getChild(0);
	if (!(firstRow instanceof model.Element)) return;
	const firstCell = firstRow.getChild(0);
	if (!(firstCell instanceof model.Element && firstCell.name === TABLE_CELL)) return;
	const paragraph = firstCell.getChild(0);
	if (!(paragraph instanceof model.Element)) return;
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(paragraph, 0));
	});
}
