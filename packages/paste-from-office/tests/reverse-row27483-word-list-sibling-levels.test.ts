// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '@editor-clone/clipboard';
import { List } from '@editor-clone/list';
import { PasteFromOffice, normalizeOfficeHtml } from '../src/index.js';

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

const WORD_NESTED_ORDERED_LIST = `
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;&nbsp;</span></span>Parent</p>
<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">a.<span>&nbsp;&nbsp;&nbsp;</span></span>Child A</p>
<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">b.<span>&nbsp;&nbsp;&nbsp;</span></span>Child B</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.<span>&nbsp;&nbsp;&nbsp;</span></span>Sibling</p>`;

const EXPECTED_NORMALIZED_LIST =
	'<ol><li>Parent<ol style="list-style-type: lower-latin"><li>Child A</li><li>Child B</li></ol></li><li>Sibling</li></ol>';
const EXPECTED_EDITOR_DATA =
	'<ol><li><p>Parent</p><ol style="list-style-type: lower-latin"><li>Child A</li><li>Child B</li></ol></li><li>Sibling</li></ol>';

describe('reverse row 27483 / tinymce#4973 Word nested list paste', () => {
	it('keeps same-level nested Word list entries as siblings after paste', async () => {
		expect(normalizeOfficeHtml(WORD_NESTED_ORDERED_LIST)).toBe(EXPECTED_NORMALIZED_LIST);

		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const empty = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(empty)));
		const event = createHtmlPasteEvent(WORD_NESTED_ORDERED_LIST);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(EXPECTED_EDITOR_DATA);
		await editor.destroy();
	});
});
