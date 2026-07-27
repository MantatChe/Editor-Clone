// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

function findListItem(node: model.Node): model.Element | null {
	if (node instanceof model.Element && node.name === 'listItem') return node;
	if (!(node instanceof model.Element)) return null;
	for (const child of node.getChildren()) {
		const found = findListItem(child);
		if (found) return found;
	}
	return null;
}

describe('issue corpus row 15070 / reference-editor#17488', () => {
	it('keeps numbered markers when converting a nested list item to a numbered list', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li><p>Parent</p><ul><li><p>Nested</p></li></ul></li></ul>');
		const root = editor.model.getRoot('main')!;
		const nested = findListItem(root.getChild(0)!);
		expect(nested).not.toBeNull();

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nested!, 0)));
		editor.execute('numberedList');

		const data = editor.getData();
		expect(data).toContain('<ol>');
		expect(data).toContain('Nested');
		expect(data).not.toContain('<ol></ol>');
		await editor.destroy();
	});
});
