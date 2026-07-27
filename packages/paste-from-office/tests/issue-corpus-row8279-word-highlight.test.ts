// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '@editor-clone/clipboard';
import { Highlight } from '../../highlight/src/index.js';
import { PasteFromOffice } from '../src/index.js';
import { normalizeOfficeHtml } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}, plugins: ReadonlyArray<PluginConstructor>): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: { getData: (type: string) => (type === 'text/html' ? html : '') },
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 8279 / reference-editor#7295', () => {
	it('promotes Word mso-highlight into a standard background color declaration', () => {
		const normalized = normalizeOfficeHtml(
			'<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p><span style="mso-highlight:yellow">Marked</span></p></body></html>',
		);

		expect(normalized).toContain('background-color:yellow');
		expect(normalized).not.toContain('mso-highlight');
	});

	it('preserves Word marker highlight through the paste pipeline', async () => {
		const editor = await TestEditor.create(
			{
				highlight: {
					options: [{ title: 'Word yellow', model: 'wordYellow', className: 'ck-highlight-marker-word-yellow', color: 'yellow', type: 'marker' }],
				},
			},
			[Paragraph, Clipboard, PasteFromOffice, Highlight],
		);
		const event = createHtmlPasteEvent(
			'<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p><span style="mso-highlight:yellow">Marked</span></p></body></html>',
		);
		editor.editing.view.fire('paste', event);

		expect(editor.getData()).toContain('ck-highlight-marker-word-yellow');
		expect(editor.getData()).toContain('Marked');
		await editor.destroy();
	});
});
