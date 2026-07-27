// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { ListEditing } from '../../list/src/index.js';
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

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: { length: 0, item: () => null },
			items: [],
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 23570 / tinymce#797 copied list-item paste', () => {
	it('pastes a copied bullet item at list end as a sibling item, not as an indented child list', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, ListEditing, Clipboard]);
		editor.setData('<ul><li>Test</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));

		editor.editing.view.fire('paste', createPasteEvent('<ul><li>Test</li></ul>', 'Test'));

		expect(editor.getData()).toBe('<ul><li>Test</li><li>Test</li></ul>');
		expect(editor.getData()).not.toContain('<li><ul>');
		await editor.destroy();
	});
});
