// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { Widget } from '@editor-clone/widget';
import { Clipboard } from '../src/index.js';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Widget, Table, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('reverse row 20032 / reference-editor#20032', () => {
	it('serializes a selection spanning a first and last table widget', async () => {
		const editor = await TestEditor.create({
			initialData:
				'<table><tr><td><p>first</p></td></tr></table><p>middle</p><table><tr><td><p>last</p></td></tr></table>',
		});
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer =>
			writer.setSelection(
				writer.createRange(writer.createPositionAt(root, 0), writer.createPositionAt(root, root.maxOffset)),
			),
		);
		const event = {
			preventDefault: vi.fn(),
			clipboardData: { setData: vi.fn() },
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('copy', event);

		const setData = (event.clipboardData as unknown as { setData: ReturnType<typeof vi.fn> }).setData;
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(setData).toHaveBeenCalledWith('text/html', expect.stringContaining('first'));
		expect(setData).toHaveBeenCalledWith('text/html', expect.stringContaining('last'));
		expect(editor.model.selection.containsEntireContent(root)).toBe(true);
		await editor.destroy();
	});
});
