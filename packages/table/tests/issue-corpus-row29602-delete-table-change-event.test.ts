import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29602 / tinymce#9328', () => {
	it('emits change:data when deleting a pre-existing table', async () => {
		const editor = await TestEditor.create({ initialData: '<table><tr><td><p>Existing</p></td></tr></table>' });
		const events: unknown[] = [];
		editor.on('change:data', (_info, payload) => events.push(payload));
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(cell, 0)));

		editor.execute('deleteTable');

		expect(events).toHaveLength(1);
		expect(editor.getData()).not.toContain('<table');
		await editor.destroy();
	});
});
