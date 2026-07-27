// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { ColorEditing, ParagraphEditing, TestEditor } from './_helpers.js';

const flushCommands = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

describe('reverse row 28707 / tinymce#7050', () => {
	it('applies a new inline color across two previously colored lines without introducing font tags', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ColorEditing]);
		editor.setData(
			'<p><span style="color: blue">First line</span></p><p><span style="color: green">Second line</span></p>',
		);
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(second, 'end')),
			);
		});

		editor.execute('fontColor', { value: '#ff0000' });
		await flushCommands();

		const data = editor.getData();
		expect(data).toBe(
			'<p><span style="color: #ff0000">First line</span></p><p><span style="color: #ff0000">Second line</span></p>',
		);
		expect(data).not.toContain('<font');
		await editor.destroy();
	});
});
