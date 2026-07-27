// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { Clipboard } from '@editor-clone/clipboard';
import LineHeightEditing from '../../line-height/src/lineheightediting.js';
import { PasteFromOffice, normalizeGoogleDocsHtml } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, List, Clipboard, LineHeightEditing, PasteFromOffice],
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

const GOOGLE_DOCS_LIST_WITH_LINE_SPACING =
	'<!--StartFragment--><b id="docs-internal-guid-row27514" style="font-weight: normal;">' +
	'<ul><li><p style="line-height:1.15">Alpha</p></li><li><p style="line-height:1.15">Beta</p></li></ul>' +
	'</b><!--EndFragment-->';

describe('reverse row 27514 / tinymce#5006 Google Docs list line spacing', () => {
	it('keeps Google Docs list paragraph wrappers when they carry line-height spacing', async () => {
		expect(normalizeGoogleDocsHtml(GOOGLE_DOCS_LIST_WITH_LINE_SPACING)).toBe(
			'<ul><li><p style="line-height:1.15">Alpha</p></li><li><p style="line-height:1.15">Beta</p></li></ul>',
		);

		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const empty = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(empty)));
		const event = createHtmlPasteEvent(GOOGLE_DOCS_LIST_WITH_LINE_SPACING);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(
			'<ul><li><p style="line-height:1.15">Alpha</p></li><li><p style="line-height:1.15">Beta</p></li></ul>',
		);
		await editor.destroy();
	});
});
