// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, Table, Clipboard]);
		return editor;
	}
}

function createPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: { getData: (type: string) => (type === 'text/html' ? html : '') },
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 8342 / reference-editor#7379', () => {
	it('does not retain empty paragraphs surrounding a pasted table', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Before</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.fire(
			'paste',
			createPasteEvent('<p> </p><table><tr><td>X</td></tr></table><p> </p>'),
		);

		const data = editor.getData();
		expect(data).toContain('<table>');
		expect(data).not.toMatch(/<p>\s*<\/p><table>/);
		expect(data).not.toMatch(/<\/table><p>\s*<\/p>/);
		await editor.destroy();
	});
});
