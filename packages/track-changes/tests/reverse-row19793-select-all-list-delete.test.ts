// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { List } from '../../list/dist/index.js';
import { TrackChangesEditing, TrackChanges, TestEditor, Paragraph } from './_helpers.js';

describe('issue corpus row 16145 / reference-editor#19793', () => {
	it('removes the whole list after accepting a select-all deletion suggestion', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<ul><li>Item</li></ul>',
				trackChanges: { enabled: true, currentUser: { id: 'alice', name: 'Alice' } },
			},
			[Paragraph, List, TrackChanges],
		);
		try {
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));
			const event = new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true });
			editor.editing.view.fire('beforeinput', event);

			const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
			expect(event.defaultPrevented).toBe(true);
			expect(editing.repository.pendingSuggestions.some(suggestion => suggestion.type === 'deletion')).toBe(true);
			editor.execute('acceptAllSuggestions');

			expect(editor.getData()).not.toContain('<li>');
			expect(editor.getData()).not.toContain('<ul>');
			expect(editor.getData()).toBe('<p></p>');
		} finally {
			await editor.destroy();
		}
	});
});
