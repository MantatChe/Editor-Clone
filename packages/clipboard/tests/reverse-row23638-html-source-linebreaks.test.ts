// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { BlockQuote } from '../../block-quote/src/index.js';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}, plugins: ReadonlyArray<PluginConstructor> = [Paragraph, BlockQuote, Clipboard]) {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function pasteEvent(html: string, text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: { getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? text : '') },
	} as unknown as ClipboardEvent;
}

describe('reverse rows 23638/23616 HTML/plain paste linebreak handling', () => {
	it('uses the HTML payload instead of preserving formatting-only source linebreaks as plain text', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		editor.editing.view.fire('paste', pasteEvent('<p>Alpha\n<span>Beta</span></p>', 'Alpha\nBeta'));

		expect(editor.getData()).toBe('<p>Alpha Beta</p>');
		await editor.destroy();
	});

	it('pastes a blockquote HTML selection without adding extra blank br-only paragraphs', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		editor.editing.view.fire('paste', pasteEvent('<blockquote><b>Bold</b> <i>Italic</i></blockquote>', 'Bold Italic'));

		expect(editor.getData()).toContain('<blockquote>');
		expect(editor.getData()).not.toContain('<br><br>');
		await editor.destroy();
	});
});
