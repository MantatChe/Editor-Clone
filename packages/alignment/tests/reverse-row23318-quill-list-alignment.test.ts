// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Alignment } from '../src/index.js';
import { TestEditor } from './_helpers.js';
import { List } from '../../list/src/index.js';

describe('reverse row 23318 / slab/quill#4741 list alignment paste import', () => {
	it('preserves Quill ql-align-center/right classes on pasted list items', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Alignment]);
		editor.setData(
			'<ol><li data-list="ordered"><span class="ql-ui" contenteditable="false"></span>A</li><li data-list="ordered" class="ql-align-center"><span class="ql-ui" contenteditable="false"></span>B</li><li data-list="ordered" class="ql-align-right"><span class="ql-ui" contenteditable="false"></span>C</li></ol>',
		);

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		const third = list.getChild(2) as model.Element;

		expect(first.getAttribute('alignment')).toBeUndefined();
		expect(second.getAttribute('alignment')).toBe('center');
		expect(third.getAttribute('alignment')).toBe('right');
		expect(editor.getData()).toBe(
			'<ol><li>A</li><li style="list-style-position: inside;text-align:center">B</li><li style="list-style-position: inside;text-align:right">C</li></ol>',
		);
		await editor.destroy();
	});
});
