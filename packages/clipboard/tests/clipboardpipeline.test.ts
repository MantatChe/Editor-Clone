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

function createPlainPasteEvent(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

function createUriListPasteEvent(uriList: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/uri-list' ? uriList : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('ClipboardPipeline input limits', () => {
	it('rejects oversized plain-text paste and prevents native insertion', async () => {
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			clipboard: { maxPlainTextBytes: 4 },
		});
		const event = createPlainPasteEvent('hello');

		expect(() => editor.editing.view.fire('paste', event)).toThrow();
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p></p>');

		await editor.destroy();
	});

	it('accepts plain-text paste within the configured limit', async () => {
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			clipboard: { maxPlainTextBytes: 8 },
		});
		const event = createPlainPasteEvent('ok');

		editor.editing.view.fire('paste', event);
		expect(editor.getData()).toBe('<p>ok</p>');

		await editor.destroy();
	});

	it('row 22874 / slab/quill#4060: pastes URL-only iOS share-sheet payloads from text/uri-list', async () => {
		const editor = await TestEditor.create({
			initialData: '<p></p>',
		});
		const event = createUriListPasteEvent('# copied from iOS share sheet\nhttps://example.com/shared?x=1#frag\n');

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p>https://example.com/shared?x=1#frag</p>');

		await editor.destroy();
	});

	it('row 12969 / reference-editor#14019: large Notepad-style multiline paste uses the direct model path', async () => {
		const lines = Array.from({ length: 5001 }, (_, index) => `line-${index}`);
		const text = lines.join('\n');
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			clipboard: { maxPlainTextBytes: text.length + 100 },
		});
		const event = createPlainPasteEvent(text);

		expect(() => editor.editing.view.fire('paste', event)).not.toThrow();

		const root = editor.model.getRoot('main')!;
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(root.childCount).toBe(lines.length);
		expect(((root.getChild(0) as model.Element).getChild(0) as model.Text).data).toBe('line-0');
		expect(((root.getChild(5000) as model.Element).getChild(0) as model.Text).data).toBe('line-5000');
		await editor.destroy();
	});

	it('cuts selected text and collapses at the original range start', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0);
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph!, 1), writer.createPositionAt(paragraph!, 4)),
			);
		});
		const setData = vi.fn();
		const event = {
			preventDefault: vi.fn(),
			clipboardData: { setData },
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('cut', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(setData).toHaveBeenCalledWith('text/plain', 'ell');
		expect(editor.getData()).toBe('<p>ho</p>');
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);

		await editor.destroy();
	});
});
