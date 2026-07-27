// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { UndoTestEditor } from './_helpers.js';

describe('reverse Slate row 17185 / slate#1418', () => {
	it('does not crash when Ctrl+Z is invoked before any edit', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });

		expect(() => editor.execute('undo')).not.toThrow();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});
});
