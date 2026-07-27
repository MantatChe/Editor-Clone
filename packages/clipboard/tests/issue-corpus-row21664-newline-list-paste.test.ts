// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function plainPaste(text: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: { getData: (type: string) => (type === 'text/plain' ? text : '') },
	} as unknown as ClipboardEvent;
}

describe('Quill issue row 21664 / quill#2531', () => {
	it('pastes newline text inside the current list item instead of before the list', async () => {
		const editor = await TestEditor.create({ initialData: '<ul><li>One</li></ul>' }, [Paragraph, List, Clipboard]);
		const item = ((editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0)) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));
		editor.editing.view.fire('paste', plainPaste('Two\n'));

		expect(editor.getData()).toBe('<ul><li><p>OneTwo</p><p></p></li></ul>');
		expect(editor.getData()).not.toMatch(/^<p>/);
		await editor.destroy();
	});
});
