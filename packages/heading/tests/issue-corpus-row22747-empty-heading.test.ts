// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 22747 / quill#3853', () => {
	it('converts an emptied heading back to a paragraph', async () => {
		const editor = await TestEditor.create({ initialData: '<h2>Heading</h2>' });
		const root = editor.model.getRoot('main')!;
		const heading = root.getChild(0) as model.Element;

		editor.model.change(writer => writer.remove(writer.createRangeIn(heading)));

		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});
});
