// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { Indent } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21682 / quill#2550', () => {
	it('keeps an ordered list ordered when indenting an item', async () => {
		const editor = await TestEditor.create({ initialData: '<ol><li>One</li><li>Two</li></ol>' }, [Paragraph, List, Indent]);
		const list = editor.model.getRoot('main')!.getChild(0)!;
		const secondItem = list.getChild(1)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(secondItem)));
		editor.execute('indent');

		expect(editor.getData()).toContain('<ol>');
		expect(editor.getData()).not.toContain('<ul>');
		await editor.destroy();
	});
});
