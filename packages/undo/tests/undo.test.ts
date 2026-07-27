// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { ImageEditing } from '@editor-clone/image';
import { Paragraph, Undo, UndoTestEditor } from './_helpers.js';

const flushCommands = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

const textContent = (element: model.Element): string =>
	[...element.getChildren()].map(child => (child as model.Text).data).join('');

describe('Undo plugin', () => {
	it('single undo reverts last batch', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('hi', p, 0);
		});

		await flushCommands();
		expect(editor.commands.get('undo')?.isEnabled).toBe(true);
		editor.execute('undo');

		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(p.isEmpty).toBe(true);
		await editor.destroy();
	});

	it('undo then redo restores content', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('x', p, 0);
		});

		await flushCommands();
		editor.execute('undo');
		await flushCommands();
		expect(editor.commands.get('redo')?.isEnabled).toBe(true);
		editor.execute('redo');

		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect((p.getChild(0) as model.Text).data).toBe('x');
		await editor.destroy();
	});

	it('undo and redo restore the batch selection snapshots', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>ab</p>' });
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(p, 2));
		});

		editor.model.change(writer => {
			writer.insertText('X', p, 'end');
			writer.setSelection(writer.createPositionAt(p, 3));
		});

		await flushCommands();
		expect(textContent(p)).toBe('abX');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(3);

		editor.execute('undo');
		expect(textContent(p)).toBe('ab');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(2);

		editor.execute('redo');
		expect(textContent(p)).toBe('abX');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(3);

		await editor.destroy();
	});

	it('row 15400 / reference-editor#18170: redo restores selection at the split position after Enter-like paragraph split', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>foo bar</p>' });
		const root = editor.model.getRoot('main')!;
		const original = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(original, 4));
		});

		editor.model.change(
			writer => {
				const paragraph = root.getChild(0) as model.Element;
				const splitPos = writer.createPositionAt(paragraph, 4);
				const { position: insertionPos } = writer.split(splitPos);
				const newParagraph =
					insertionPos.nodeAfter instanceof model.Element
						? insertionPos.nodeAfter
						: (root.getChild(1) as model.Element);
				writer.setSelection(writer.createPositionAt(newParagraph, 0));
			},
			{ inputType: 'insertParagraph', inputKey: 'Enter' },
		);

		await flushCommands();
		expect(editor.getData()).toBe('<p>foo </p><p>bar</p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(1));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

		editor.execute('undo');
		await flushCommands();
		expect(editor.getData()).toBe('<p>foo bar</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(4);

		editor.execute('redo');
		await flushCommands();
		expect(editor.getData()).toBe('<p>foo </p><p>bar</p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(1));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

		await editor.destroy();
	});

	it('undo across IME-style insert batch', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('你', p, 0);
		});

		await flushCommands();
		editor.execute('undo');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(p.isEmpty).toBe(true);
		await editor.destroy();
	});

	it('three typed batches → three undos drain stack and revert all', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('a', p, 0);
		});
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('b', p, 1);
		});
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('c', p, 2);
		});

		await flushCommands();
		editor.execute('undo');
		editor.execute('undo');
		editor.execute('undo');

		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(p.isEmpty).toBe(true);

		await flushCommands();
		expect(editor.commands.get('undo')?.isEnabled).toBe(false);
		expect(editor.commands.get('redo')?.isEnabled).toBe(true);

		await flushCommands();
		editor.execute('redo');
		editor.execute('redo');
		editor.execute('redo');

		expect(textContent(p)).toBe('abc');
		await editor.destroy();
	});

	it('row 8973 / reference-editor#8214: undo/redo after deleting across three paragraphs does not crash', async () => {
		const editor = await UndoTestEditor.create();
		const root = editor.model.getRoot('main')!;

		for (let i = 0; i < 3; i++) {
			editor.model.change(writer => {
				const paragraph = writer.insertElement('paragraph', root, 'end');
				writer.insertText('test', paragraph, 0);
			});
		}
		await flushCommands();

		editor.model.change(writer => {
			const first = root.getChild(0) as model.Element;
			const third = root.getChild(2) as model.Element;
			writer.remove(
				writer.createRange(writer.createPositionAt(first, 2), writer.createPositionAt(third, 2)),
			);
		});
		await flushCommands();

		const dataAfterDelete = editor.getData();
		expect(dataAfterDelete).toContain('st');
		for (let i = 0; i < 4; i++) {
			expect(() => editor.execute('undo')).not.toThrow();
			await flushCommands();
		}
		expect(editor.getData()).toBe('<p></p>');

		for (let i = 0; i < 4; i++) {
			expect(() => editor.execute('redo')).not.toThrow();
			await flushCommands();
		}
		expect(editor.getData()).toBe(dataAfterDelete);
		await editor.destroy();
	});

	it('row 15528 / reference-editor#18415: undoing a multi-paragraph deletion then the paste removes all pasted paragraphs', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		editor.setData('<p>One</p><p>Two</p><p>Three</p>');
		await flushCommands();

		const root = editor.model.getRoot('main')!;
		const second = root.getChild(1) as model.Element;
		const third = root.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.remove(writer.createRange(writer.createPositionBefore(second), writer.createPositionAfter(third)));
		});
		await flushCommands();

		expect(editor.getData()).toBe('<p>One</p>');
		editor.execute('undo');
		await flushCommands();
		expect(editor.getData()).toBe('<p>One</p><p>Two</p><p>Three</p>');
		editor.execute('undo');
		await flushCommands();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 11640 / reference-editor#12001: undoing two inserted images does not throw', async () => {
		const pngA =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';
		const pngB = 'data:image/png;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==';
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			Undo,
			ImageEditing,
		]);

		editor.data.insertHtml(`<figure class="image"><img src="${pngA}" alt="A"></figure>`);
		editor.data.insertHtml(`<figure class="image"><img src="${pngB}" alt="B"></figure>`);
		await flushCommands();
		expect(editor.getData()).toContain('alt="A"');
		expect(editor.getData()).toContain('alt="B"');

		expect(() => editor.execute('undo')).not.toThrow();
		expect(() => editor.execute('undo')).not.toThrow();
		await flushCommands();

		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('coalesces consecutive typing undo groups into one undo step', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		for (const [text, offset] of [
			['a', 0],
			['b', 1],
			['c', 2],
		] as const) {
			editor.model.change(
				writer => {
					const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
					writer.insertText(text, p, offset);
				},
				{ undoGroup: 'typing' },
			);
		}

		await flushCommands();
		editor.execute('undo');

		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(p.isEmpty).toBe(true);
		await flushCommands();
		expect(editor.commands.get('undo')?.isEnabled).toBe(false);
		expect(editor.commands.get('redo')?.isEnabled).toBe(true);

		editor.execute('redo');
		expect(textContent(p)).toBe('abc');
		await editor.destroy();
	});

	it('row 12683 / reference-editor#13538: public setData creates an undoable replacement step', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>1 2 3</p>' });

		editor.setData('<p>4</p>');
		await flushCommands();

		expect(editor.getData()).toBe('<p>4</p>');
		expect(editor.commands.get('undo')?.isEnabled).toBe(true);
		editor.execute('undo');
		await flushCommands();

		expect(editor.getData()).toBe('<p>1 2 3</p>');
		await editor.destroy();
	});

	it('row 14963 / reference-editor#17267: undoing two document-fragment insertions inside a paragraph does not create a bad position path', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>abcdef</p>' });
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			const paragraph = root.getChild(0) as model.Element;
			const fragment = new model.DocumentFragment([writer.createText('X')]);
			writer.insert(fragment, writer.createPositionAt(paragraph, 3));
		});
		editor.model.change(writer => {
			const paragraph = root.getChild(0) as model.Element;
			const fragment = new model.DocumentFragment([writer.createText('Y')]);
			writer.insert(fragment, writer.createPositionAt(paragraph, 4));
		});
		await flushCommands();

		expect(editor.getData()).toBe('<p>abcXYdef</p>');
		expect(() => editor.execute('undo')).not.toThrow();
		expect(() => editor.execute('undo')).not.toThrow();
		await flushCommands();

		expect(editor.getData()).toBe('<p>abcdef</p>');
		await editor.destroy();
	});

	it('clears undo stack after transparent non-undoable data load', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>Hello</p>' });
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('X', p, 0);
		});
		await flushCommands();
		expect(editor.commands.get('undo')?.isEnabled).toBe(true);

		editor.data.set('<p>Different</p>');
		await flushCommands();
		expect(editor.commands.get('undo')?.isEnabled).toBe(false);

		expect(() => editor.execute('undo')).not.toThrow();
		expect(editor.getData()).toBe('<p>Different</p>');
		await editor.destroy();
	});

	it('undo stack tracks batches after transform-style concurrent edit', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('local', p, 0);
		});
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.insertText('peer', p, 'end');
		});
		await flushCommands();
		expect(editor.commands.get('undo')?.isEnabled).toBe(true);
		editor.execute('undo');
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect((p.getChild(0) as model.Text).data).toBe('local');
		await editor.destroy();
	});
});
