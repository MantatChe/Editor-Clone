// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Bold, Italic, Paragraph, TestEditor } from './_helpers.js';

describe('Paragraph + Bold integration', () => {
	it('loads HTML with strong, toggles bold via UI, round-trips', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Bold]);
		editor.setData('<p>hello <strong>world</strong></p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		let world: model.Text | null = null;
		for (const child of paragraph.getChildren()) {
			if (child instanceof model.Text && child.hasAttribute('bold')) {
				world = child;
				break;
			}
		}
		expect(world?.hasAttribute('bold')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(world!));
		});

		const button = editor.ui.componentFactory.create('bold');
		button.set('isEnabled', true);
		button.render();
		button.element?.click();

		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(world!.hasAttribute('bold')).toBe(false);
		expect(editor.getData()).toBe('<p>hello world</p>');

		editor.model.change(writer => {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			const text = [...paragraph.getChildren()].find(
				(c): c is model.Text => c instanceof model.Text && c.data.includes('world'),
			)!;
			writer.setSelection(writer.createRangeOn(text));
		});

		button.element?.click();
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>hello <strong>world</strong></p>');

		await editor.destroy();
	});

	it('row 2379 serializes adjacent same-priority inline wrappers as one optimized element', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Bold, Italic]);
		editor.setData('<p>This is an editor instance.</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});
		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 11), writer.createPositionAt(paragraph, 17)),
			);
		});
		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><em>This is an <strong>editor</strong> instance.</em></p>');
		await editor.destroy();
	});
});
