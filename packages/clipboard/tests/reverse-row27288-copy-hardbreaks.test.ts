// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { HardBreak } from '../../hard-break/src/index.js';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, HardBreak, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createClipboardWriteEvent(): ClipboardEvent & { readonly written: Map<string, string> } {
	const written = new Map<string, string>();
	return {
		written,
		preventDefault: vi.fn(),
		clipboardData: {
			setData: (type: string, value: string) => {
				written.set(type, value);
			},
		},
	} as unknown as ClipboardEvent & { readonly written: Map<string, string> };
}

describe('reverse row 27288 / tinymce#4766 copy line breaks', () => {
	it('preserves hard line breaks in text/plain clipboard output', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Alpha<br>Beta<br>Gamma</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		const copy = createClipboardWriteEvent();

		editor.editing.view.fire('copy', copy);

		expect(copy.preventDefault).toHaveBeenCalledTimes(1);
		expect(copy.written.get('text/plain')).toBe('Alpha\nBeta\nGamma');
		expect(copy.written.get('text/html')).toBe('<p>Alpha<br>Beta<br>Gamma</p>');
		await editor.destroy();
	});
});
