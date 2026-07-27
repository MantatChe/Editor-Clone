// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Indent } from '@editor-clone/indent';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('row 29730 / tinymce#9679: container-aware indent limit', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
	});

	it('disables Increase indent per selected paragraph before content reaches the right edge', async () => {
		const source = document.createElement('div');
		source.innerHTML = '<p>First</p><p>Second</p>';
		document.body.append(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Indent],
			toolbar: { items: ['indent', 'outdent'] },
			indent: {
				offset: 40,
				max: 10,
				constrainToEditable: true,
				minimumContentWidth: 60,
			},
		});
		const editable = editor.ui.view.editableView.element!;
		Object.defineProperty(editable, 'clientWidth', { configurable: true, value: 220 });
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const second = root.getChild(1) as model.Element;
		const indent = editor.commands.get('indent')!;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));
		for (let index = 0; index < 10; index++) editor.execute('indent');

		expect(first.getAttribute('indent')).toBe(4);
		expect(indent.isEnabled).toBe(false);
		expect(editor.getData()).toContain('<p style="margin-left:160px">First</p>');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));
		await Promise.resolve();
		expect(indent.isEnabled).toBe(true);
		expect(second.hasAttribute('indent')).toBe(false);
	});
});
