// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Heading } from '../src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21712 / quill#2583', () => {
	it('applies heading formatting to the selected paragraph', async () => {
		const editor = await TestEditor.create({ initialData: '<p>First</p><p>Selected line</p><p>Last</p>' }, [Paragraph, Heading]);
		const selected = editor.model.getRoot('main')!.getChild(1)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(selected)));
		editor.execute('heading', { value: 'heading2' });

		expect(editor.getData()).toBe('<p>First</p><h2>Selected line</h2><p>Last</p>');
		await editor.destroy();
	});
});
