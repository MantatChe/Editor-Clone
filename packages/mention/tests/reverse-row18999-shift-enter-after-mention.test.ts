// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HARD_BREAK_COMMAND, HardBreak } from '../../hard-break/dist/index.js';
import { MENTION_COMMAND } from '../src/index.js';
import { Paragraph, TestEditor, Typing } from './_helpers.js';
import { MentionEditing } from '../src/index.js';

function flushAsync(): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, 0));
}

describe('issue corpus row 18999', () => {
	it('opens the mention dropdown after a soft break following a line-start mention', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'bob', name: 'Bob' }] }] },
			},
			[Paragraph, Typing, HardBreak, MentionEditing],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute(MENTION_COMMAND, { item: { id: 'alice', name: 'Alice' }, marker: '@' });
		editor.execute(HARD_BREAK_COMMAND);
		editor.model.change(writer => {
			writer.insertText('@', paragraph, paragraph.maxOffset);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(host).toBeTruthy();
		expect(host?.textContent).toContain('Bob');
		expect(editor.getData()).toContain('<br>');
		await editor.destroy();
	});
});
