// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { MediaEmbedEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 8509 / reference-editor#7604', () => {
	it('keeps the media command enabled for a selected media embed inside a table cell', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, MediaEmbedEditing]);
		editor.setData(
			'<table><tr><td><figure class="media"><oembed url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></oembed></figure></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = table.getChild(0)!.getChild(0) as model.Element;
		const embed = cell.getChild(1) as model.Element;
		expect(embed.name).toBe('mediaEmbed');

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(embed)));
		expect(editor.model.selection.getSelectedElement()).toBe(embed);
		const command = editor.commands.get('insertMediaEmbed');
		expect(command?.isEnabled).toBe(true);
		expect(command?.execute({ url: 'https://www.youtube.com/watch?v=abc123XYZ_9' })).toBe(true);
		expect(embed.getAttribute('url')).toBe('https://www.youtube.com/watch?v=abc123XYZ_9');

		await editor.destroy();
	});
});
