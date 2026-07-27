// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { ImageEditing } from '../../image/src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, ImageEditing, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createGifDropEvent(): DragEvent {
	const file = new File(['gif-bytes'], 'animated.gif', { type: 'image/gif' });
	return {
		preventDefault: vi.fn(),
		target: null,
		clientY: 0,
		dataTransfer: {
			getData: () => '',
			types: ['Files'],
			files: Object.assign([file], { item: (index: number) => (index === 0 ? file : null), length: 1 }),
			effectAllowed: 'copy',
			dropEffect: 'copy',
		},
	} as unknown as DragEvent;
}

describe('issue corpus row 19004', () => {
	it('accepts image/gif files in the drag-and-drop upload path', async () => {
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter: context => ({
						async upload() {
							return { src: `/uploads/${context.file.name}` };
						},
					}),
				},
			},
		});
		editor.setData('<p>before</p>');

		const drop = createGifDropEvent();
		editor.editing.view.fire('drop', drop);
		await new Promise<void>(resolve => setTimeout(resolve, 100));

		expect(drop.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('/uploads/animated.gif');
		await editor.destroy();
	});
});
