// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21741 / quill#2614', () => {
	it('renders the bulleted-list command as an unordered list', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Item</p>' }, [Paragraph, List]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('bulletedList');

		expect(editor.getData()).toBe('<ul><li>Item</li></ul>');
		expect(editor.getData()).not.toContain('<ol>');
		await editor.destroy();
	});
});
