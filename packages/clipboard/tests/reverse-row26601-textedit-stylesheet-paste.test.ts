// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { BoldEditing } from '../../basic-styles/src/index.js';
import { FontFamilyEditing, FontSizeEditing } from '../../font/src/index.js';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createHtmlPasteEvent(html: string, text = ''): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

const TEXTEDIT_HTML = `<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01//EN" "http://www.w3.org/TR/html4/strict.dtd">
<html>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta http-equiv="Content-Style-Type" content="text/css">
<meta name="Generator" content="Cocoa HTML Writer">
<style type="text/css">
p.p1 {margin: 0.0px 0.0px 0.0px 0.0px; font: 36.0px 'Courier New'}
</style>
</head>
<body>
<p class="p1"><b>Some text here</b></p>
</body>
</html>`;

describe('reverse worker rows 26601/26600 / tinymce#4001/#4000 TextEdit stylesheet paste', () => {
	it('inlines simple full-document stylesheet rules before clipboard metadata is stripped', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			Clipboard,
			FontFamilyEditing,
			FontSizeEditing,
			BoldEditing,
		]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.editing.view.fire('paste', createHtmlPasteEvent(TEXTEDIT_HTML, 'Some text here'));

		const data = editor.getData();
		expect(data).toContain('font-family: Courier New');
		expect(data).toContain('font-size: 36.0px');
		expect(data).toContain('<strong>Some text here</strong>');
		await editor.destroy();
	});

	it('keeps TextEdit stylesheet-derived font formatting on repeated paste', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			Clipboard,
			FontFamilyEditing,
			FontSizeEditing,
			BoldEditing,
		]);
		editor.setData('<p></p>');
		let paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.editing.view.fire('paste', createHtmlPasteEvent(TEXTEDIT_HTML, 'Some text here'));

		paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.fire('paste', createHtmlPasteEvent(TEXTEDIT_HTML, 'Some text here'));

		const data = editor.getData();
		expect((data.match(/font-family: Courier New/g) ?? []).length).toBeGreaterThanOrEqual(2);
		expect(data).toMatch(/<span style=\"font-size: 36\.0px\">[\s\S]*<strong>Some text here<\/strong>[\s\S]*<strong>Some text here<\/strong>[\s\S]*<\/span>/);
		await editor.destroy();
	});
});
