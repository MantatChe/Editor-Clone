import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, Clipboard]);
		return editor;
	}
}

function pasteEvent(html: string, text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData(type: string): string {
				if (type === 'text/html') return html;
				if (type === 'text/plain') return text;
				return '';
			},
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 29678 / tinymce#9535 paste_as_text', () => {
	let editor: TestEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
	});

	it('uses text/plain and strips rich formatting when the compatibility option is true', async () => {
		editor = await TestEditor.create({
			initialData: '<p></p>',
			paste_as_text: true,
		});
		const event = pasteEvent('<p><strong>Bold</strong> <a href="https://example.test">link</a></p>', 'Bold link');

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Bold link</p>');
	});

	it('also supports the namespaced option and derives plain text when HTML is the only payload', async () => {
		editor = await TestEditor.create({
			initialData: '<p></p>',
			clipboard: {
				pasteAsText: true,
			},
		});
		const event = pasteEvent('<p><strong>Bold</strong><br>next</p>', '');

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Bold</p><p>next</p>');
	});
});
