// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Image } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo } from '@editor-clone/undo';
import { TrailingNode } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const flushCommands = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

describe('TrailingNodeEditing', () => {
	it('adds an editable paragraph after a terminal block image loaded from data', async () => {
		const editor = await TestEditor.create({ initialData: '<figure><img src="/x.png" alt="x"></figure>' });

		expect(root(editor).childCount).toBe(2);
		expect(child(editor, 0).name).toBe('image');
		expect(child(editor, 1).name).toBe('paragraph');
		expect(editor.getData()).toBe('<figure class="image"><img src="/x.png" alt="x"></figure><p></p>');
		await editor.destroy();
	});

	it('does not add another paragraph when the document already ends in an editable block', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure><img src="/x.png" alt="x"></figure><p>Landing</p>',
		});

		expect(root(editor).childCount).toBe(2);
		expect(child(editor, 1).name).toBe('paragraph');
		expect(editor.getData()).toBe('<figure class="image"><img src="/x.png" alt="x"></figure><p>Landing</p>');
		await editor.destroy();
	});

	it('adds a landing paragraph after a terminal table loaded from data', async () => {
		const editor = await TestEditor.create({
			initialData: '<table><tr><td><p>A</p></td></tr></table>',
		});

		expect(root(editor).childCount).toBe(2);
		expect(child(editor, 0).name).toBe('table');
		expect(child(editor, 1).name).toBe('paragraph');
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table><p></p>');
		await editor.destroy();
	});

	it('recreates the trailing paragraph when a user deletes it after a terminal widget', async () => {
		const editor = await TestEditor.create({ initialData: '<figure><img src="/x.png" alt="x"></figure>' });
		const originalTrailing = child(editor, 1);

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAfter(child(editor, 0)));
			writer.remove(originalTrailing);
		});

		expect(root(editor).childCount).toBe(2);
		expect(child(editor, 0).name).toBe('image');
		expect(child(editor, 1).name).toBe('paragraph');
		expect(child(editor, 1)).not.toBe(originalTrailing);
		expect(editor.getData()).toBe('<figure class="image"><img src="/x.png" alt="x"></figure><p></p>');
		await editor.destroy();
	});

	it('keeps object insertion and the trailing paragraph in one undoable batch', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p>' }, [Paragraph, Image, TrailingNode, Undo]);

		editor.model.change(writer => {
			const image = writer.createElement('image', { src: '/x.png', alt: 'x' });
			writer.insert(image, root(editor), 'end');
			writer.setSelection(writer.createPositionAfter(image));
		});
		await flushCommands();

		expect(editor.getData()).toBe('<p>A</p><figure class="image"><img src="/x.png" alt="x"></figure><p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(child(editor, 2));

		editor.execute('undo');
		await flushCommands();
		expect(editor.getData()).toBe('<p>A</p>');

		editor.execute('redo');
		await flushCommands();
		expect(editor.getData()).toBe('<p>A</p><figure class="image"><img src="/x.png" alt="x"></figure><p></p>');
		await editor.destroy();
	});

	it('normalizes HTML insertion so pasted terminal widgets keep an editable landing block', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Image, TrailingNode]);
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(child(editor, 0), 0));
		});

		editor.data.insertHtml('<figure><img src="/x.png" alt="x"></figure>');

		expect(editor.getData()).toBe('<p></p><figure class="image"><img src="/x.png" alt="x"></figure><p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(child(editor, 2));
		await editor.destroy();
	});

	it('can ignore configured terminal widget names', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure><img src="/x.png" alt="x"></figure>',
			trailingNode: { ignore: ['image'] },
		});

		expect(root(editor).childCount).toBe(1);
		expect(editor.getData()).toBe('<figure class="image"><img src="/x.png" alt="x"></figure>');
		await editor.destroy();
	});

	it('can be disabled while the package is loaded', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure><img src="/x.png" alt="x"></figure>',
			trailingNode: false,
		});

		expect(root(editor).childCount).toBe(1);
		expect(editor.getData()).toBe('<figure class="image"><img src="/x.png" alt="x"></figure>');
		await editor.destroy();
	});
});
