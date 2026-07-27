// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard, type ClipboardInputData } from '../src/index.js';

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

function createPasteEvent(): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: { length: 0, item: () => null },
			items: [],
			getData: (type: string) => (type === 'text/html' ? '<p>Original HTML</p>' : 'Original HTML'),
		},
	} as unknown as ClipboardEvent;
}

describe('issue corpus global row 7729 / reference-editor#6312', () => {
	it('lets clipboardInput listeners override HTML through dataTransfer.setData', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		let observed = '';
		editor.editing.view.on('clipboardInput', (_info, data) => {
			const input = data as ClipboardInputData;
			input.dataTransfer.setData('text/html', '<p>HTML data override</p>');
			observed = input.dataTransfer.getData('text/html');
		});

		editor.editing.view.fire('paste', createPasteEvent());

		expect(observed).toBe('<p>HTML data override</p>');
		expect(editor.getData()).toBe('<p>HTML data override</p>');
		await editor.destroy();
	});
});
