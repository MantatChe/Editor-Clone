// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16826 / slate#752', () => {
	it('applies a heading to the selected block without changing the next block', async () => {
		const editor = await TestEditor.create({ initialData: '<p>first</p><p>second</p>' });
		try {
			const root = editor.model.getRoot('main')!;
			const first = root.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(first)));
			editor.execute('heading', { value: 'heading2' });

			expect((root.getChild(0) as model.Element).name).toBe('heading2');
			expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		} finally {
			await editor.destroy();
		}
	});
});
