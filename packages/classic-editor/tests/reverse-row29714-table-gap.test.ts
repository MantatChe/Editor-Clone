// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { Details } from '@editor-clone/details';
import { ClassicEditor } from '../src/index.js';

function descendants(parent: model.Element, name: string): model.Element[] {
	const found: model.Element[] = [];
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (child.name === name) found.push(child);
		found.push(...descendants(child, name));
	}
	return found;
}

describe('reverse row 29714 / tinymce#9630 accordion table gaps', () => {
	it('does not inject row heights when nested details are reordered, collapsed, and expanded', async () => {
		const container = document.createElement('div');
		document.body.appendChild(container);
		const editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Table, Details],
			toolbar: { items: [] },
			details: { serializeCollapsed: true },
			initialData:
				'<table><tbody>' +
				'<tr><td><details open><summary>Collapsible 1</summary>' +
				'<table><tbody>' +
				'<tr><td><details open><summary>Nested 1</summary><p>One</p></details></td></tr>' +
				'<tr><td><details open><summary>Nested 2</summary><p>Two</p></details></td></tr>' +
				'</tbody></table></details></td></tr>' +
				'<tr><td><details open><summary>Collapsible 2</summary><p>Body</p></details></td></tr>' +
				'</tbody></table>',
		});

		const root = editor.model.getRoot('main')!;
		const outerTable = descendants(root, 'table')[0]!;
		const outerRows = [...outerTable.getChildren()].filter(
			(child): child is model.Element => child instanceof model.Element && child.name === 'tableRow',
		);
		expect(outerRows).toHaveLength(2);

		editor.model.change(writer => {
			writer.move(writer.createRangeOn(outerRows[1]!), writer.createPositionAt(outerTable, 0));
			for (const details of descendants(root, 'details')) {
				writer.setAttribute('detailsCollapsed', true, details);
			}
		});

		const collapsedData = editor.getData();
		expect(collapsedData).not.toMatch(/<tr[^>]*(?:height\s*=|style\s*=\s*"[^"]*height\s*:)/iu);
		for (const row of editor.ui.view.editableView.element!.querySelectorAll('tr')) {
			expect(row.style.height).toBe('');
		}

		editor.model.change(writer => {
			for (const details of descendants(root, 'details')) {
				writer.setAttribute('detailsCollapsed', false, details);
			}
		});

		const expandedData = editor.getData();
		expect(expandedData).not.toMatch(/<tr[^>]*(?:height\s*=|style\s*=\s*"[^"]*height\s*:)/iu);
		expect(expandedData.indexOf('Collapsible 2')).toBeLessThan(expandedData.indexOf('Collapsible 1'));
		expect(descendants(root, 'details')).toHaveLength(4);

		await editor.destroy();
		container.remove();
	});
});
