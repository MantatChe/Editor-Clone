// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createEdgeCfHtmlPasteEvent(html: string, plain = 'Welcome'): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => {
				if (type === 'text/html') return html;
				if (type === 'text/plain') return plain;
				return '';
			},
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 26244 / tinymce#3593 Edge CF_HTML paste', () => {
	it('strips CF_HTML clipboard headers and inserts only the copied fragment', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const html =
			'Version:1.0\r\n' +
			'StartHTML:000000238\r\n' +
			'EndHTML:000002001\r\n' +
			'StartFragment:000000125\r\n' +
			'EndFragment:000000132\r\n' +
			'StartSelection:000000125\r\n' +
			'EndSelection:000000132\r\n' +
			'SourceURL:https://s.codepen.io/tinymce/fullembedgrid/YydQrY?type=embed&animations=run\r\n' +
			'<html><body><!--StartFragment-->Welcome<!--EndFragment--></body></html>';

		const event = createEdgeCfHtmlPasteEvent(html);
		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p>Welcome</p>');
		expect(editor.getData()).not.toContain('StartHTML');
		expect(editor.getData()).not.toContain('SourceURL');
		await editor.destroy();
	});
});
