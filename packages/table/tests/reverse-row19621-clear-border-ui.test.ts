// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_BORDER } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19621 / reference-editor#19621', () => {
	it('allows clearing an existing table border from the properties dialog', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="border:1px solid red"><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));

		const dialog = editor.ui.componentFactory.create('tableProperties') as unknown as {
			element: HTMLElement | null;
			render(): void;
			open(): void;
			destroy(): void;
			set(name: string, value: unknown): void;
		};
		dialog.render();
		dialog.set('value', { border: '1px solid red' });
		dialog.open();
		try {
			const border = dialog.element?.querySelector<HTMLInputElement>('input[aria-label="Table border"]');
			expect(border).toBeTruthy();
			expect(border?.placeholder).toContain('blank clears');
			if (!border) return;
			border.value = '';
			dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="Apply table properties"]')?.click();

			expect(table.getAttribute(TABLE_BORDER)).toBeUndefined();
			expect(editor.getData()).not.toContain('border:1px solid red');
		} finally {
			dialog.destroy();
			await editor.destroy();
		}
	});
});
