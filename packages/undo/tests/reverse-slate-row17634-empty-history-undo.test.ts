// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { UndoTestEditor } from './_helpers.js';

describe('Slate issue replay: row 17634 / slate#2260', () => {
	it('does not throw when undo is executed with an empty history', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });

		expect(() => editor.execute('undo')).not.toThrow();
		expect(editor.getData()).toBe('<p></p>');

		await editor.destroy();
	});
});
