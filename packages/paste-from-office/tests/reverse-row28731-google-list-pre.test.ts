// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { Clipboard } from '@editor-clone/clipboard';
import { PasteFromOffice } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, List, Clipboard, PasteFromOffice],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 28731 / tinymce#7094 Google Docs list paste', () => {
	it('unwraps Google Docs list paragraph wrappers so white-space:pre list items do not create an extra line', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const empty = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(empty)));
		const event = createHtmlPasteEvent(
			'<!--StartFragment--><b id="docs-internal-guid-row28731" style="font-weight: normal;">' +
				'<ul><li style="white-space: pre"><p>test</p></li></ul></b><!--EndFragment-->',
		);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<ul><li>test</li></ul>');
		expect(editor.getData()).not.toMatch(/white-space/i);

		await editor.destroy();
	});
});
