// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 19363 / reference-editor#19363', () => {
	it('disables Insert image via URL in read-only mode', async () => {
		const editor = await TestEditor.create();
		const control = editor.ui.componentFactory.create('insertImage');
		control.render();
		document.body.appendChild(control.element!);
		editor.enableReadOnlyMode('row-19363');

		const button = control.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert image via URL"]')!;
		expect(button.disabled).toBe(true);
		control.destroy();
		await editor.destroy();
	});
});
