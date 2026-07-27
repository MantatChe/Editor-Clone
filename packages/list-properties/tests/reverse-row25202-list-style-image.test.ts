// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { DEFAULT_LIST_STYLE_VALUE } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 25202 / tinymce#2428', () => {
	it('writes list-style-image:none when applying an explicit bullet style so external CSS images cannot mask it', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>Bullet</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('listStyle', { value: 'circle' });

		expect(editor.getData()).toBe(
			'<ul style="list-style-image:none;list-style-type:circle"><li>Bullet</li></ul>',
		);

		editor.execute('listStyle', { value: DEFAULT_LIST_STYLE_VALUE });

		expect(editor.getData()).toBe('<ul><li>Bullet</li></ul>');
		await editor.destroy();
	});
});
