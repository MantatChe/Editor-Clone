// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BlockQuote, TestEditor } from './_helpers.js';

describe('Slate issue replay: row 17094 / slate#1247', () => {
	it('applies block quote only to a triple-click-like first-block selection', async () => {
		const editor = await TestEditor.create({ initialData: '<p>First paragraph</p><p>Second paragraph</p>' });
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const second = root.getChild(1) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(second, 0)),
			);
		});

		editor.execute('blockQuote');

		expect(editor.getData()).toBe('<blockquote><p>First paragraph</p></blockquote><p>Second paragraph</p>');
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});
});
