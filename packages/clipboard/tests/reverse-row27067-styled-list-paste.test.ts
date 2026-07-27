// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { BoldEditing } from '@editor-clone/basic-styles';
import { ListEditing } from '../../list/src/index.js';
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

function createClipboardWriteEvent(): ClipboardEvent & { readonly written: Map<string, string>; prevented: boolean } {
	const written = new Map<string, string>();
	const event = {
		prevented: false,
		preventDefault() {
			this.prevented = true;
		},
		clipboardData: {
			setData: (type: string, value: string) => written.set(type, value),
		},
		written,
	};
	return event as unknown as ClipboardEvent & { readonly written: Map<string, string>; prevented: boolean };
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

async function flush(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));
}

describe('reverse row 27067 / tinymce#4514', () => {
	it('pastes styled text copied from a list item over selected text without creating an extra list item', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<ul><li><strong>Styled</strong></li><li>Target</li></ul>' },
			[Paragraph, ListEditing, BoldEditing, Clipboard],
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const sourceItem = list.getChild(0) as model.Element;
		const targetItem = list.getChild(1) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeIn(sourceItem)));
		const copy = createClipboardWriteEvent();
		editor.editing.view.fire('copy', copy);

		expect(copy.prevented).toBe(true);
		expect(copy.written.get('text/plain')).toBe('Styled');
		expect(copy.written.get('text/html')).toBe('<li><strong>Styled</strong></li>');

		editor.model.change(writer => writer.setSelection(writer.createRangeIn(targetItem)));
		editor.editing.view.fire('paste', createPasteEvent(copy.written.get('text/html') ?? '', copy.written.get('text/plain') ?? ''));
		await flush();

		expect(editor.getData()).toBe('<ul><li><strong>Styled</strong></li><li><strong>Styled</strong></li></ul>');
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).childCount).toBe(2);
		await editor.destroy();
	});

	it('row 7626 / reference-editor#6208: pasting bold list text does not add needless paragraph wrappers', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p>Before</p>' },
			[Paragraph, ListEditing, BoldEditing, Clipboard],
		);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(root, 'end')));

		editor.editing.view.fire(
			'paste',
			createPasteEvent('<ul><li><strong>GBPUSD</strong></li></ul>', 'GBPUSD'),
		);
		await flush();

		expect(editor.getData()).toContain('<ul><li><strong>GBPUSD</strong></li></ul>');
		expect(editor.getData()).not.toContain('<li><p>');
		await editor.destroy();
	});
});
