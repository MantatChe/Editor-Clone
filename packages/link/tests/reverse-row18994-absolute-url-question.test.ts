// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 18994', () => {
	it('keeps an explicitly supplied absolute entry URL unchanged', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>entry</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5))),
		);

		editor.execute('link', { href: 'https://example.com/entry' });

		expect(editor.getData()).toContain('href="https://example.com/entry"');
		await editor.destroy();
	});
});
