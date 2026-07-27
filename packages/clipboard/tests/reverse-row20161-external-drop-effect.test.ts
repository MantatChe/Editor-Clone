// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(config: EditorCreateConfig = {}, plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Clipboard]) {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('reverse row 20161 / reference-editor#20161', () => {
	it('requests copy for external dragover even when the source allows moving', async () => {
		const editor = await TestEditor.create();
		const event = {
			preventDefault: vi.fn(),
			dataTransfer: { effectAllowed: 'copyMove', dropEffect: 'copy' },
		} as unknown as DragEvent;

		editor.editing.view.fire('dragover', event);

		expect(event.dataTransfer!.dropEffect).toBe('copy');
		await editor.destroy();
	});
});
